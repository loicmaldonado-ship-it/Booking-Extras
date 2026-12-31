"use client";

import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { definirCompteurOnglet } from "@/lib/onglet/titre";
import Link from "@/components/ui/lien";
import { Bell, Check, CheckCheck, ChevronDown, Clapperboard, Share2, FileText, MessageCircle, UserPlus, Video, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  markAllNotificationsLues,
  markNotificationsLues,
  markNotificationsTraitees,
} from "@/lib/notifications/actions";
import { releverCloche } from "@/lib/releve-client";
import { aDuNouveau, jouerSonNotif, preparerSon, reglerSon, sonActif, suivreReglageSon, type RelevePrecedent, releveUtile } from "@/lib/son-notifs";
import type { AppNotification, NotificationType } from "@/lib/notifications/types";
import { libelleJour, retirerTraitees, type BlocProjet, type LigneNotif, type PanneauRange } from "@/lib/notifications/rangement";

// Chargée seulement quand on l'ouvre.
const NotifsTelephone = dynamic(() => import("@/components/notifs-telephone").then((m) => m.NotifsTelephone), { ssr: false });

const POLL_INTERVAL_MS = 60_000;

// Chaque sorte a sa pastille de couleur (repère visuel) ; le texte de la ligne dit toujours de quoi il s'agit.
const TYPE_META: Record<NotificationType, { label: string; icon: LucideIcon; tuile: string }> = {
  candidature: { label: "Candidatures", icon: FileText, tuile: "bg-[#fce7f3] text-[#9d174d] border-[#f9a8d4]" },
  reponse: { label: "Réponses", icon: MessageCircle, tuile: "bg-[#ccfbf1] text-[#115e59] border-[#5eead4]" },
  compte_cree: { label: "Comptes", icon: UserPlus, tuile: "bg-[#ede9fe] text-[#5b21b6] border-[#c4b5fd]" },
  casting: { label: "Casting", icon: Video, tuile: "bg-[#fef3c7] text-[#92400e] border-[#fcd34d]" },
  validation: { label: "Validation MES", icon: Clapperboard, tuile: "bg-[#dcfce7] text-[#166534] border-[#86efac]" },
  partage: { label: "Liens partagés", icon: Share2, tuile: "bg-[#dbeafe] text-[#1e3a8a] border-[#93c5fd]" },
};

const FILTERS: { key: NotificationType | "tous"; label: string }[] = [
  { key: "tous", label: "Tout" },
  { key: "candidature", label: "Candidatures" },
  { key: "reponse", label: "Réponses" },
  { key: "compte_cree", label: "Comptes" },
  { key: "casting", label: "Casting" },
  { key: "validation", label: "Validation MES" },
  { key: "partage", label: "Liens partagés" },
];


// « Lu », « Traité », « Voir les autres » : de vrais boutons, lisibles, sous la ligne (27/12/2026).
const BOUTON_LIGNE =
  "flex items-center gap-1.5 rounded-full border-2 border-border-strong bg-ink px-3.5 py-1.5 text-sm font-semibold text-text transition-colors hover:border-text";

// « À faire » : les dernières notifications d'une ligne sont écrites directement, sans avoir à déplier.
const APERCU_A_FAIRE = 3;

const VIDE: PanneauRange = { aFaire: [], pourInfo: [], ancien: [] };

// Marque lues des notifications dans le rangement affiché (tout de suite, avant l'enregistrement).
function appliquerLu(r: PanneauRange, ids: Set<string>, now: string): PanneauRange {
  const ligne = (l: LigneNotif): LigneNotif => {
    if (!l.items.some((n) => ids.has(n.id) && !n.lu_at)) return l;
    const items = l.items.map((n) => (ids.has(n.id) && !n.lu_at ? { ...n, lu_at: now } : n));
    return { ...l, items, nbNonLus: items.filter((n) => !n.lu_at).length };
  };
  const bloc = (b: BlocProjet): BlocProjet => ({ ...b, lignes: b.lignes.map(ligne) });
  return { aFaire: r.aFaire.map(bloc), pourInfo: r.pourInfo.map(bloc), ancien: r.ancien.map(ligne) };
}

export function NotificationsBell() {
  const [open, setOpen] = useState(false);
  // Réglage « 📱 Sur mon téléphone » : à part du panneau, qui se ferme dès qu'on clique ailleurs.
  const [telephone, setTelephone] = useState(false);
  // Arrivée depuis une notification du téléphone (/notifs → « /?notifs=1 ») : le panneau s'ouvre, l'adresse est nettoyée.
  const pathname = usePathname();
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("notifs")) return;
    const timeout = setTimeout(() => {
      url.searchParams.delete("notifs");
      window.history.replaceState(window.history.state, "", url);
      setOpen(true);
    }, 0);
    return () => clearTimeout(timeout);
  }, [pathname]);
  const [rangement, setRangement] = useState<PanneauRange>(VIDE);
  // Notification arrivée pendant que la page est ouverte : sa ligne descend dans le panneau et reste encadrée un
  // instant (une seule fois, jamais pour celles déjà là au premier relevé).
  const [charge, setCharge] = useState(false);
  const [suivi, setSuivi] = useState<{ cle: string; connus: Set<string> | null }>({ cle: "", connus: null });
  const [arrivees, setArrivees] = useState<Set<string>>(() => new Set());
  // Les lignes déjà rangées dans « Déjà vu » comptent comme connues : une ancienne qui remonte parce qu'une nouvelle
  // la rejoint n'est pas encadrée, seule la nouvelle l'est.
  const idsPanneau = [...[...rangement.aFaire, ...rangement.pourInfo].flatMap((b) => b.lignes), ...rangement.ancien].flatMap((l) => [
    l.cle,
    ...l.items.map((n) => n.id),
  ]);
  const clePanneau = idsPanneau.join(",");
  if (charge && (suivi.connus === null || clePanneau !== suivi.cle)) {
    const nouvelles = suivi.connus ? idsPanneau.filter((id) => !suivi.connus!.has(id)) : [];
    setSuivi({ cle: clePanneau, connus: new Set([...(suivi.connus ?? []), ...idsPanneau]) });
    if (nouvelles.length > 0) setArrivees(new Set(nouvelles));
  }
  const arriveeJouee = (id: string) => (e: React.AnimationEvent) => {
    if (e.target !== e.currentTarget) return;
    setArrivees((s) => {
      const reste = new Set(s);
      reste.delete(id);
      return reste;
    });
  };
  const [unreadCount, setUnreadCount] = useState(0);
  const [filter, setFilter] = useState<NotificationType | "tous">("tous");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [ancienOuvert, setAncienOuvert] = useState(false);
  const [, startTransition] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const relevePrecedent = useRef<RelevePrecedent | null>(null);
  // Réglage du son, par appareil. Côté serveur (premier rendu) : activé, comme le réglage de départ.
  const son = useSyncExternalStore(suivreReglageSon, sonActif, () => true);
  useEffect(() => preparerSon(), []);

  // Relevé par une simple demande (src/app/api/releve), plus par une action serveur : celles-ci passent une à la fois,
  // et un clic qui enregistre attendait la fin du relevé en cours (vitesse, 12/12/2026).
  async function refresh() {
    const panel = await releverCloche();
    if (!panel) return; // pas de réponse (page quittée, réseau coupé, session expirée) : nouvel essai au tour suivant
    // Petit son quand une notification « À faire » arrive (envoi de casting, retour de la MES, commentaire, réponse).
    // Pas pour « Pour info » (candidatures, comptes créés : il en arrive toute la journée — demande de Loïc), jamais
    // au premier relevé de la page, ni quand on marque « lu ».
    const lignesAFaire = panel.rangement.aFaire.flatMap((bloc) => bloc.lignes);
    const idsNonLus = lignesAFaire.flatMap((l) => l.items.filter((n) => !n.lu_at).map((n) => n.id));
    const nonLusAFaire = lignesAFaire.reduce((n, l) => n + l.nbNonLus, 0);
    if (aDuNouveau(relevePrecedent.current, idsNonLus, nonLusAFaire)) jouerSonNotif();
    relevePrecedent.current = { ids: new Set([...(relevePrecedent.current?.ids ?? []), ...idsNonLus]), compte: nonLusAFaire };
    setRangement(panel.rangement);
    setUnreadCount(panel.unreadCount);
    setCharge(true);
  }

  useEffect(() => {
    const timeout = setTimeout(refresh, 0);
    // Onglet du navigateur en arrière-plan : le relevé continue seulement si le son est activé, pour sonner quand
    // une notification « À faire » arrive (13/12/2026) ; son coupé, aucun relevé. Un relevé dès qu'on y revient.
    const interval = setInterval(() => {
      if (releveUtile()) refresh();
    }, POLL_INTERVAL_MS);
    const auRetour = () => {
      if (!document.hidden) refresh();
    };
    document.addEventListener("visibilitychange", auRetour);
    return () => {
      clearTimeout(timeout);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", auRetour);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const timeout = setTimeout(refresh, 0);
    return () => clearTimeout(timeout);
  }, [open]);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  // Marque lus localement tout de suite (compteur, mentions « nouveau »), l'enregistrement suit.
  function markRead(items: AppNotification[]) {
    const ids = items.filter((n) => !n.lu_at).map((n) => n.id);
    if (ids.length === 0) return;
    setRangement((r) => appliquerLu(r, new Set(ids), new Date().toISOString()));
    setUnreadCount((c) => Math.max(0, c - ids.length));
    // Si la base refuse, on recharge l'état réel au lieu d'afficher des notifications lues à tort.
    startTransition(async () => {
      const res = await markNotificationsLues(ids);
      if (res?.error) await refresh();
    });
  }

  // « Traité » : la ligne sort du panneau tout de suite (pour toute l'équipe), l'enregistrement suit.
  function markTraite(items: AppNotification[]) {
    const ids = items.map((n) => n.id);
    if (ids.length === 0) return;
    const nonLus = items.filter((n) => !n.lu_at).length;
    setRangement((r) => retirerTraitees(r, new Set(ids)));
    setUnreadCount((c) => Math.max(0, c - nonLus));
    startTransition(async () => {
      const res = await markNotificationsTraitees(ids);
      setErreur(res?.error ?? null);
      if (res?.error) await refresh();
    });
  }

  function handleMarkAllRead() {
    const tous = [...rangement.aFaire, ...rangement.pourInfo].flatMap((b) => b.lignes).concat(rangement.ancien);
    setRangement((r) => appliquerLu(r, new Set(tous.flatMap((l) => l.items.map((n) => n.id))), new Date().toISOString()));
    setUnreadCount(0);
    startTransition(async () => {
      const res = await markAllNotificationsLues();
      if (res?.error) await refresh();
    });
  }

  // Filtres : seulement les sortes présentes, avec le nombre de nouvelles.
  const toutesLignes = [...rangement.aFaire, ...rangement.pourInfo].flatMap((b) => b.lignes).concat(rangement.ancien);
  const nouveauxParType = new Map<NotificationType, number>();
  for (const l of toutesLignes) nouveauxParType.set(l.type, (nouveauxParType.get(l.type) ?? 0) + l.nbNonLus);
  const garde = (l: LigneNotif) => filter === "tous" || l.type === filter;
  const filtrer = (blocs: BlocProjet[]) =>
    blocs.map((b) => ({ ...b, lignes: b.lignes.filter(garde) })).filter((b) => b.lignes.length > 0);
  const aFaire = filtrer(rangement.aFaire);
  const pourInfo = filtrer(rangement.pourInfo);
  const ancien = rangement.ancien.filter(garde);
  const maintenant = new Date();

  // Onglet du navigateur : le nombre de « À faire » non lues passe devant le titre (« (3) Bookings · HG · 19/12 »),
  // visible depuis une autre fenêtre. Seulement « À faire », comme le son : les « Pour info » arrivent toute la journée.
  const aFaireNonLues = rangement.aFaire.reduce((n, bloc) => n + bloc.lignes.reduce((m, l) => m + l.nbNonLus, 0), 0);
  useEffect(() => {
    definirCompteurOnglet(aFaireNonLues);
  }, [aFaireNonLues]);
  useEffect(() => () => definirCompteurOnglet(0), []);

  // Nouvelle notification : la cloche se balance une fois et le chiffre saute.
  const [compteVu, setCompteVu] = useState(unreadCount);
  const [balance, setBalance] = useState(0);
  if (unreadCount !== compteVu) {
    setCompteVu(unreadCount);
    if (unreadCount > compteVu) setBalance((b) => b + 1);
  }

  // Détail d'une ligne : une notification par rangée, écrite en entier (jamais coupée), avec son jour.
  function rangee(n: AppNotification) {
    const contenu = (
      <>
        <span className="min-w-0 flex-1 break-words">{n.titre}</span>
        <span className="shrink-0 text-[13px] font-normal text-text-muted">{libelleJour(n.created_at, maintenant)}</span>
      </>
    );
    const classe = cn(
      "flex items-baseline justify-between gap-3 rounded-lg px-3 py-2 text-[15px] leading-snug text-text",
      n.lu_at ? "font-normal" : "font-semibold"
    );
    return (
      <li key={n.id} className={arrivees.has(n.id) ? "ligne-arrivee rounded-lg" : undefined} onAnimationEnd={arriveeJouee(n.id)}>
        {n.lien ? (
          <Link
            href={n.lien}
            onClick={() => {
              markRead([n]);
              setOpen(false);
            }}
            className={cn(classe, "hover:bg-ink-raised")}
          >
            {contenu}
          </Link>
        ) : (
          <div className={classe}>{contenu}</div>
        )}
      </li>
    );
  }

  // Une ligne = une sorte de notification pour une annonce ou un projet. « À faire » : les 3 dernières sont écrites
  // directement dessous (27/12/2026 — Loïc : « un truc bien clair, pas des trucs tout petits ») ; « Pour info » et
  // « Plus ancien » restent repliés.
  function ligne(l: LigneNotif, { avecProjet = false, apercu = 0 }: { avecProjet?: boolean; apercu?: number } = {}) {
    const meta = TYPE_META[l.type];
    const Icon = meta.icon;
    const multiple = l.items.length > 1;
    const isOpen = expanded === l.cle;
    const nouveau = l.nbNonLus > 0;
    const principal = l.type === "candidature" && l.annonceTitre ? `« ${l.annonceTitre} »` : l.titre;
    const details = [
      l.type === "candidature" && l.annonceTitre && l.items.length > 0 ? l.titre : null,
      l.aTrier > 0 ? `${l.aTrier.toLocaleString("fr-FR")} à trier` : null,
    ].filter(Boolean);
    const visibles = multiple ? (isOpen ? l.items : l.items.slice(0, apercu)) : [];
    const caches = multiple ? l.items.length - visibles.length : 0;
    const contenu = (
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2", meta.tuile)}>
          <Icon size={20} strokeWidth={2} />
        </span>
        <div className="min-w-0 flex-1">
          <p className={cn("break-words text-base leading-snug", nouveau ? "font-bold text-text" : "font-medium text-text-muted")}>
            {avecProjet && <span className="text-text-muted">{l.projetNom} · </span>}
            {principal}
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-text-muted">
            {nouveau && (
              <span className="rounded-md bg-coral px-2 py-0.5 text-xs font-bold text-ink">
                {l.nbNonLus > 1 ? `${l.nbNonLus} nouvelles` : "Nouveau"}
              </span>
            )}
            {details.length > 0 && <span className="font-semibold text-text">{details.join(" · ")}</span>}
            {l.latestAt && <span>{multiple ? "dernière " : ""}{libelleJour(l.latestAt, maintenant)}</span>}
          </p>
        </div>
      </div>
    );
    return (
      <div
        key={l.cle}
        className={cn("flex flex-col gap-2.5 px-4 py-3.5", nouveau ? "bg-ink" : "bg-ink/60", arrivees.has(l.cle) && "ligne-arrivee")}
        onAnimationEnd={arriveeJouee(l.cle)}
      >
        {l.lien ? (
          <Link
            href={l.lien}
            onClick={() => {
              markRead(l.items);
              setOpen(false);
            }}
            className="-m-1.5 flex min-w-0 rounded-xl p-1.5 transition-colors hover:bg-ink-raised"
          >
            {contenu}
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => (multiple ? setExpanded(isOpen ? null : l.cle) : markRead(l.items))}
            className="-m-1.5 flex min-w-0 rounded-xl p-1.5 text-left transition-colors hover:bg-ink-raised"
          >
            {contenu}
          </button>
        )}
        {visibles.length > 0 && (
          <ul className="flex flex-col divide-y divide-border rounded-xl border-2 border-border bg-ink-raised/60">{visibles.map(rangee)}</ul>
        )}
        {(l.items.length > 0 || multiple) && (
          <div className="flex flex-wrap items-center gap-2">
            {multiple && (caches > 0 || isOpen) && l.items.length > apercu && (
              <button
                type="button"
                onClick={() => setExpanded(isOpen ? null : l.cle)}
                aria-expanded={isOpen}
                className={BOUTON_LIGNE}
              >
                {isOpen ? "Replier" : apercu > 0 ? `Voir les ${caches} autres` : `Voir les ${l.items.length}`}
                <ChevronDown size={16} aria-hidden className={cn("transition-transform", isOpen && "rotate-180")} />
              </button>
            )}
            {nouveau && (
              <button type="button" onClick={() => markRead(l.items)} className={BOUTON_LIGNE}>
                <Check size={16} strokeWidth={2.5} aria-hidden /> Lu
              </button>
            )}
            {l.items.length > 0 &&
              (l.aTrier === 0 ? (
                <button
                  type="button"
                  onClick={() => markTraite(l.items)}
                  title="Retire cette ligne du panneau, pour toute l'équipe"
                  className={BOUTON_LIGNE}
                >
                  <CheckCheck size={16} strokeWidth={2.5} aria-hidden /> Traité
                </button>
              ) : (
                <span className="text-[13px] text-text-muted">S&apos;enlève quand tout est trié.</span>
              ))}
          </div>
        )}
      </div>
    );
  }

  // Une partie = un bandeau de couleur (À faire : vert plein ; Pour info : violet) puis une carte en relief par projet.
  function partie(titre: string, aide: string, blocs: BlocProjet[], bandeau: string, apercu: number) {
    const nouveaux = blocs.flatMap((b) => b.lignes).reduce((t, l) => t + l.nbNonLus, 0);
    return (
      <section className="flex flex-col gap-3 px-3 py-3.5">
        <div className={cn("flex items-center justify-between gap-3 rounded-xl px-4 py-2.5 shadow-sm", bandeau)}>
          <h3 className="text-lg font-bold">{titre}</h3>
          <span className="text-sm font-semibold">{nouveaux > 0 ? `${nouveaux} nouvelle${nouveaux > 1 ? "s" : ""}` : aide}</span>
        </div>
        {blocs.map((b) => (
          <div
            key={b.projetId ?? "global"}
            className="flex flex-col overflow-hidden rounded-2xl border-2 border-border-strong bg-ink shadow-[0_2px_6px_rgba(24,15,38,0.12)]"
          >
            <p className="border-b-2 border-border bg-ink-raised px-4 py-2 text-sm font-bold uppercase tracking-wide text-text">
              🎬 {b.projetNom}
            </p>
            <div className="flex flex-col divide-y-2 divide-border">{b.lignes.map((l) => ligne(l, { apercu }))}</div>
          </div>
        ))}
      </section>
    );
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-border-strong text-text transition-colors hover:border-coral/60 hover:text-text"
        aria-label={unreadCount > 0 ? `Notifications, ${unreadCount > 9 ? "9+" : unreadCount} non lues` : "Notifications"}
      >
        <span key={balance} className={balance > 0 ? "cloche-balance inline-flex" : "inline-flex"}>
          <Bell size={16} strokeWidth={1.75} />
        </span>
        {unreadCount > 0 && (
          <span key={`n-${balance}`} className={`${balance > 0 ? "saut " : ""}absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-coral px-1 text-[10px] font-semibold text-ink`}>
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-x-3 top-16 z-50 flex max-h-[80vh] flex-col overflow-hidden rounded-2xl border-2 border-border-strong bg-ink-raised-2 shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:max-h-[calc(100vh-5.5rem)] sm:w-[36rem]">
          <div className="flex shrink-0 items-center justify-between gap-3 border-b-2 border-border px-4 py-3">
            <h2 className="text-xl font-bold max-sm:text-lg">Notifications</h2>
            {unreadCount > 0 ? (
              <button type="button" onClick={handleMarkAllRead} className={cn(BOUTON_LIGNE, "shrink-0 whitespace-nowrap max-sm:px-3")}>
                <CheckCheck size={16} strokeWidth={2} aria-hidden />
                Tout marquer <span className="max-sm:hidden">comme </span>lu
              </button>
            ) : (
              <span className="text-sm text-text-muted">Tout est lu</span>
            )}
          </div>

          {/* shrink-0 : sans lui, quand la liste est longue, cette rangée (qui défile en largeur) se faisait écraser en
              hauteur et les filtres passaient sous le trait — signalé par Loïc le 30/12/2026. */}
          <div className="flex shrink-0 items-center gap-2 overflow-x-auto border-b-2 border-border px-4 py-3">
            {FILTERS.filter((f) => f.key === "tous" || nouveauxParType.has(f.key)).map((f) => {
              const n = f.key === "tous" ? 0 : (nouveauxParType.get(f.key) ?? 0);
              return (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setFilter(f.key)}
                  aria-pressed={filter === f.key}
                  className={cn(
                    "shrink-0 rounded-full border-2 px-3.5 py-1.5 text-sm font-semibold transition-colors",
                    filter === f.key ? "border-coral bg-coral text-ink" : "border-border-strong bg-ink text-text hover:border-text"
                  )}
                >
                  {f.label}
                  {n > 0 ? ` · ${n}` : ""}
                </button>
              );
            })}
          </div>

          {erreur && (
            <p role="alert" className="shrink-0 border-b border-border bg-danger/10 px-4 py-2 text-sm font-semibold text-danger">
              {erreur}
            </p>
          )}
          <div className="flex-1 overflow-y-auto bg-ink-raised">
            {aFaire.length === 0 && pourInfo.length === 0 && ancien.length === 0 ? (
              <p className="liste-vide px-4 py-10 text-center text-base text-text-muted">Aucune notification.</p>
            ) : (
              <>
                {aFaire.length > 0 ? (
                  partie("⚡ À faire", "castings, retours MES, commentaires, réponses", aFaire, "bg-coral text-ink", APERCU_A_FAIRE)
                ) : (
                  filter === "tous" && (
                    <p className="mx-3 mt-3.5 rounded-xl border-2 border-dashed border-border-strong px-4 py-3 text-base font-semibold text-text">
                      ⚡ À faire : rien pour l&apos;instant.
                    </p>
                  )
                )}
                {pourInfo.length > 0 && partie("📬 Pour info", "candidatures, comptes créés", pourInfo, "bg-[#4c3a78] text-ink", 0)}
                {ancien.length > 0 && (
                  <section className="mx-3 mb-3.5 mt-1 overflow-hidden rounded-2xl border-2 border-border bg-ink/70">
                    <button
                      type="button"
                      onClick={() => setAncienOuvert((v) => !v)}
                      aria-expanded={ancienOuvert}
                      className="flex w-full items-center justify-between px-4 py-3 text-left text-base font-bold text-text-muted hover:bg-ink-raised"
                    >
                      Plus ancien (déjà lu) · {ancien.length}
                      <ChevronDown size={18} className={cn("transition-transform", ancienOuvert && "rotate-180")} />
                    </button>
                    {ancienOuvert && (
                      <div className="flex flex-col divide-y-2 divide-border border-t-2 border-border">{ancien.map((l) => ligne(l, { avecProjet: true }))}</div>
                    )}
                  </section>
                )}
              </>
            )}
          </div>

          {/* Pied du panneau : le rappel « Lu / Traité » et le réglage du son, sortis de l'en-tête pour le laisser clair. */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t-2 border-border px-4 py-2.5 max-sm:px-3 max-sm:py-2">
            <p className="text-[13px] text-text-muted max-sm:hidden">
              <strong className="text-text">Lu</strong> : la ligne reste, sans « Nouveau ». <strong className="text-text">Traité</strong> : elle
              s&apos;enlève, pour toute l&apos;équipe.
            </p>
            <span className="flex flex-wrap items-center gap-2">
              {/* Son des notifications : le bouton dit son état en toutes lettres ; l'activer le fait entendre. */}
              <button
                type="button"
                aria-pressed={son}
                onClick={() => {
                  reglerSon(!son);
                  if (!son) jouerSonNotif({ essai: true });
                }}
                title={son ? "Un petit son quand une notification « À faire » arrive, ou un message ou un rappel de l'équipe. Cliquer pour le couper." : "Aucun son. Cliquer pour l'activer."}
                className={cn(
                  "rounded-full border-2 px-3 py-1 text-sm font-semibold transition-colors max-sm:px-2.5 max-sm:text-[13px]",
                  son ? "border-coral bg-coral text-ink" : "border-border-strong bg-ink text-text hover:border-text"
                )}
              >
                {son ? "🔔 Son activé" : "🔕 Son coupé"}
              </button>
              {/* Deux sons à écouter : celui d'une notification, celui d'un message ou d'un rappel de l'équipe. */}
              {son &&
                (["cloche", "equipe"] as const).map((sorte) => (
                  <button
                    key={sorte}
                    type="button"
                    onClick={() => jouerSonNotif({ essai: true, sorte })}
                    className="rounded-full border-2 border-border-strong bg-ink px-3 py-1 text-sm font-semibold text-text transition-colors hover:border-text max-sm:px-2.5 max-sm:text-[13px]"
                  >
                    {sorte === "cloche" ? "▶ Notification" : "▶ Équipe"}
                  </button>
                ))}
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setTelephone(true);
                }}
                title="Recevoir une notification sur ton téléphone, même quand le site est fermé"
                className="rounded-full border-2 border-border-strong bg-ink px-3 py-1 text-sm font-semibold text-text transition-colors hover:border-text max-sm:px-2.5 max-sm:text-[13px]"
              >
                📱 Sur mon téléphone
              </button>
            </span>
          </div>
        </div>
      )}
      {telephone && <NotifsTelephone onClose={() => setTelephone(false)} />}
    </div>
  );
}
