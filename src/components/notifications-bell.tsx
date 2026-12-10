"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { Bell, CheckCheck, ChevronDown, Clapperboard, Share2, FileText, MessageCircle, UserPlus, Video, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  getNotificationsPanel,
  markAllNotificationsLues,
  markNotificationsLues,
} from "@/lib/notifications/actions";
import type { AppNotification, NotificationType } from "@/lib/notifications/types";
import { libelleJour, type BlocProjet, type LigneNotif, type PanneauRange } from "@/lib/notifications/rangement";

const POLL_INTERVAL_MS = 60_000;

const TYPE_META: Record<NotificationType, { label: string; icon: LucideIcon; tone: string }> = {
  candidature: { label: "Candidatures", icon: FileText, tone: "text-coral" },
  reponse: { label: "Réponses", icon: MessageCircle, tone: "text-turquoise" },
  compte_cree: { label: "Comptes", icon: UserPlus, tone: "text-text" },
  casting: { label: "Casting", icon: Video, tone: "text-yellow" },
  validation: { label: "Validation MES", icon: Clapperboard, tone: "text-turquoise" },
  partage: { label: "Liens partagés", icon: Share2, tone: "text-coral" },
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
  const [rangement, setRangement] = useState<PanneauRange>(VIDE);
  const [unreadCount, setUnreadCount] = useState(0);
  const [filter, setFilter] = useState<NotificationType | "tous">("tous");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [ancienOuvert, setAncienOuvert] = useState(false);
  const [, startTransition] = useTransition();
  const containerRef = useRef<HTMLDivElement>(null);

  async function refresh() {
    let panel;
    try {
      panel = await getNotificationsPanel();
    } catch {
      return; // appel interrompu (page quittée, réseau coupé) : nouvel essai au tour suivant
    }
    setRangement(panel.rangement);
    setUnreadCount(panel.unreadCount);
  }

  useEffect(() => {
    const timeout = setTimeout(refresh, 0);
    const interval = setInterval(refresh, POLL_INTERVAL_MS);
    return () => {
      clearTimeout(timeout);
      clearInterval(interval);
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

  // Nouvelle notification : la cloche se balance une fois et le chiffre saute.
  const [compteVu, setCompteVu] = useState(unreadCount);
  const [balance, setBalance] = useState(0);
  if (unreadCount !== compteVu) {
    setCompteVu(unreadCount);
    if (unreadCount > compteVu) setBalance((b) => b + 1);
  }

  function ligne(l: LigneNotif, avecProjet = false) {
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
    const contenu = (
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        <Icon size={15} strokeWidth={1.75} className={cn("mt-0.5 shrink-0", meta.tone)} />
        <div className="min-w-0 flex-1">
          <p className={cn("text-xs leading-snug text-text", nouveau && "font-semibold")}>
            {avecProjet && <span className="text-text-muted">{l.projetNom} · </span>}
            {principal}
          </p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-text-muted">
            {nouveau && (
              <span className="rounded-full border border-text px-1.5 text-[10px] font-semibold text-text">
                {l.nbNonLus > 1 ? `${l.nbNonLus} nouvelles` : "Nouveau"}
              </span>
            )}
            {details.length > 0 && <span>{details.join(" · ")}</span>}
            {l.latestAt && <span>{multiple ? "dernière " : ""}{libelleJour(l.latestAt, maintenant)}</span>}
          </p>
        </div>
      </div>
    );
    return (
      <div key={l.cle} className={cn("rounded-lg", nouveau && "bg-coral/5")}>
        <div className="flex items-start gap-1 px-2 py-2 transition-colors hover:bg-ink-raised">
          {l.lien ? (
            <Link
              href={l.lien}
              onClick={() => {
                markRead(l.items);
                setOpen(false);
              }}
              className="flex min-w-0 flex-1"
            >
              {contenu}
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => (multiple ? setExpanded(isOpen ? null : l.cle) : markRead(l.items))}
              className="flex min-w-0 flex-1 text-left"
            >
              {contenu}
            </button>
          )}
          {multiple && (
            <button
              type="button"
              onClick={() => setExpanded(isOpen ? null : l.cle)}
              aria-label={isOpen ? "Masquer le détail" : "Voir le détail"}
              aria-expanded={isOpen}
              className="-mr-1 flex shrink-0 items-center gap-0.5 rounded-full border border-border-strong px-1.5 py-0.5 text-[10px] text-text hover:border-text"
            >
              {l.items.length}
              <ChevronDown size={12} className={cn("transition-transform", isOpen && "rotate-180")} />
            </button>
          )}
        </div>
        {multiple && isOpen && (
          <ul className="flex flex-col pb-1.5 pl-8 pr-2">
            {l.items.map((n) => (
              <li key={n.id}>
                {n.lien ? (
                  <Link
                    href={n.lien}
                    onClick={() => {
                      markRead([n]);
                      setOpen(false);
                    }}
                    className={cn(
                      "flex items-baseline justify-between gap-2 rounded px-1.5 py-1 text-[11px] text-text hover:bg-ink-raised",
                      !n.lu_at && "font-semibold"
                    )}
                  >
                    <span className="truncate">{n.titre}</span>
                    <span className="shrink-0 text-[10px] font-normal text-text-muted">{libelleJour(n.created_at, maintenant)}</span>
                  </Link>
                ) : (
                  <div className={cn("flex items-baseline justify-between gap-2 px-1.5 py-1 text-[11px] text-text", !n.lu_at && "font-semibold")}>
                    <span className="truncate">{n.titre}</span>
                    <span className="shrink-0 text-[10px] font-normal text-text-muted">{libelleJour(n.created_at, maintenant)}</span>
                  </div>
                )}
              </li>
            ))}
            {nouveau && (
              <li className="px-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => markRead(l.items)}
                  className="rounded-full border border-border-strong px-2.5 py-0.5 text-[11px] font-semibold text-text hover:border-text"
                >
                  Marquer comme lu
                </button>
              </li>
            )}
          </ul>
        )}
      </div>
    );
  }

  function partie(titre: string, aide: string, blocs: BlocProjet[]) {
    return (
      <section className="flex flex-col gap-2 px-2 py-2.5">
        <div className="flex items-baseline justify-between gap-2 px-1">
          <h3 className="text-sm font-bold text-text">{titre}</h3>
          <span className="text-[11px] text-text-muted">{aide}</span>
        </div>
        {blocs.map((b) => (
          <div key={b.projetId ?? "global"} className="flex flex-col">
            <p className="px-1 pb-0.5 text-[11px] font-bold uppercase tracking-wide text-text">{b.projetNom}</p>
            {b.lignes.map((l) => ligne(l))}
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
        <div className="fixed inset-x-3 top-16 z-50 flex max-h-[80vh] flex-col overflow-hidden rounded-xl border border-border-strong bg-ink-raised-2 shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[27rem]">
          <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2.5">
            <span className="text-sm font-semibold">Notifications</span>
            {unreadCount > 0 ? (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="flex items-center gap-1.5 rounded-full border border-border-strong px-2.5 py-1 text-xs font-semibold text-text transition-colors hover:border-text"
              >
                <CheckCheck size={13} strokeWidth={2} />
                Tout marquer comme lu
              </button>
            ) : (
              <span className="text-xs text-text-muted">Tout est lu</span>
            )}
          </div>

          <div className="flex items-center gap-1 overflow-x-auto border-b border-border px-2 py-2">
            {FILTERS.filter((f) => f.key === "tous" || nouveauxParType.has(f.key)).map((f) => {
              const n = f.key === "tous" ? 0 : (nouveauxParType.get(f.key) ?? 0);
              return (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setFilter(f.key)}
                  aria-pressed={filter === f.key}
                  className={cn(
                    "shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                    filter === f.key ? "border-coral bg-coral text-ink" : "border-border-strong text-text hover:border-text"
                  )}
                >
                  {f.label}
                  {n > 0 ? ` · ${n}` : ""}
                </button>
              );
            })}
          </div>

          <div className="flex-1 divide-y divide-border overflow-y-auto">
            {aFaire.length === 0 && pourInfo.length === 0 && ancien.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-text-muted">Aucune notification.</p>
            ) : (
              <>
                {aFaire.length > 0 ? (
                  partie("À faire", "castings, retours MES, commentaires, réponses", aFaire)
                ) : (
                  filter === "tous" && <p className="px-3 py-2.5 text-xs text-text-muted">À faire : rien pour l&apos;instant.</p>
                )}
                {pourInfo.length > 0 && partie("Pour info", "candidatures, comptes créés", pourInfo)}
                {ancien.length > 0 && (
                  <section className="px-2 py-2">
                    <button
                      type="button"
                      onClick={() => setAncienOuvert((v) => !v)}
                      aria-expanded={ancienOuvert}
                      className="flex w-full items-center justify-between rounded-lg px-1 py-1 text-left text-sm font-bold text-text hover:bg-ink-raised"
                    >
                      Plus ancien (déjà lu) · {ancien.length}
                      <ChevronDown size={14} className={cn("transition-transform", ancienOuvert && "rotate-180")} />
                    </button>
                    {ancienOuvert && ancien.map((l) => ligne(l, true))}
                  </section>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
