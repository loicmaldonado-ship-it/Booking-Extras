"use client";

import { AjouterContactsMac } from "@/components/contacts/ajouter-contacts-mac";
import { nomComplet } from "@/lib/noms";
import { useState, useTransition, type ReactNode } from "react";
import Image from "@/components/ui/image";
import Link from "@/components/ui/lien";
import { useRouter, useSearchParams } from "next/navigation";
import { cn } from "@/lib/cn";
import { FonctionsDatalist } from "@/components/projets/fonctions-datalist";
import { TONE_CLASSES } from "@/components/candidatures/onglet-picker";
import { HabitueBadge } from "@/components/candidatures/habitue-badge";
import { AlerteDistanceBadge } from "@/components/candidatures/alerte-distance";
import { JourChips, type JourCandidature } from "@/components/candidatures/jour-chips";
import { CarteCandidatures, type DecorCarte } from "@/components/candidatures/carte-candidatures";
import { TriRapide } from "@/components/candidatures/tri-rapide";
import { JoursPanneau, type JourPanneau } from "@/components/candidatures/jours-panneau";
import { getJoursDesCandidatures } from "@/lib/candidatures/actions";
import { MessageCandidatures } from "@/components/candidatures/message-candidatures";
import { AddToJourneeBar } from "@/components/bookings/add-to-journee-bar";
import { AddToCastingBar } from "@/components/casting/add-to-casting-bar";
import { AnchorButton, Button, ButtonLink } from "@/components/ui/button";
import { Modale } from "@/components/ui/modale";
import { ContactIcons } from "@/components/ui/contact-icons";
import { PreviewButton, type PreviewItem } from "@/components/figurants/figurant-preview-modal";
import type { PhotoType } from "@/lib/figurants/types";
import { setCandidatureOnglet, setCandidaturesOngletBulk } from "@/lib/candidatures/actions";
import { RangementCarte } from "@/components/candidatures/rangement-carte";
import { creerEtiquette, setEtiquettesBulk, type Etiquette } from "@/lib/candidatures/etiquettes";
import { mettreCandidaturesEnReserve } from "@/lib/reserve/actions";
import { emojiOnglet, ongletsRapides, sansAccent } from "@/lib/candidatures/onglets-affichage";
import type { Cachet, CandidatureOnglet } from "@/lib/candidatures/types";
import { CaseSelection } from "@/components/ui/case-selection";
import { BoutonGalerie, type GalleryPhoto } from "@/components/ui/zoomable-image";
import { Squelette } from "@/components/ui/squelette";

export type Row = {
  id: string;
  onglet_id: string | null;
  fonction_assignee: string | null;
  cachet_assigne: Cachet | null;
  figurants: { id: string; prenom: string; nom: string; ville: string | null; email: string | null; telephone: string | null; compte_myrole: boolean } | null;
  annonces: {
    titre: string;
    projet_id: string;
    projets: { nom: string; confidentiel: boolean; nom_code: string | null; lieu: string | null; signature: string | null } | null;
  } | null;
  portraitUrl: string | null;
  photos?: { url: string | null; type: PhotoType }[];
  // Toutes ses photos (candidature + fiche), pour « 📷 Ses photos ».
  galerie?: GalleryPhoto[];
};

export type CandidatureSummary = {
  // Hors du rayon du décor (annonce avec ciblage par lieu).
  alerteDistance?: { km: number; rayonKm: number } | null;
  questions: { label: string; reponse: boolean | null; precision?: string | null }[];
  message: string | null;
  age: number | null;
  tournages: number;
  jours: JourCandidature[];
  // Profils cochés par la personne (« 👫 Couple », « 🎭 Agent de sécurité »…).
  profils?: string[];
  // Candidature à deux : le ou la partenaire (sa propre fiche).
  partenaire?: { id: string; nom: string; portraitUrl: string | null; photos?: GalleryPhoto[] } | null;
};

// Profils cochés + partenaire, sous le nom (trombi et liste).
function ProfilsEtPartenaire({ s }: { s: CandidatureSummary | undefined }) {
  if (!s || ((s.profils ?? []).length === 0 && !s.partenaire)) return null;
  return (
    <div className="mt-0.5 flex flex-col gap-1">
      {(s.profils ?? []).length > 0 && (
        <div className="flex flex-wrap gap-1">
          {(s.profils ?? []).map((p) => (
            <span key={p} className="rounded-md border border-border-strong px-1.5 py-0.5 text-[11px] font-medium">
              {p}
            </span>
          ))}
        </div>
      )}
      {s.partenaire && (
        <Link
          href={`/figurants/${s.partenaire.id}`}
          target="_blank"
          className="flex items-center gap-1.5 self-start rounded-md border border-border-strong px-1.5 py-1 text-xs font-medium hover:border-coral/60"
          title="Ouvrir la fiche du ou de la partenaire"
        >
          <span className="relative h-7 w-6 shrink-0 overflow-hidden rounded bg-ink-raised-2">
            {s.partenaire.portraitUrl && <Image src={s.partenaire.portraitUrl} alt="" fill sizes="24px" className="object-cover" />}
          </span>
          👫 avec {s.partenaire.nom}
        </Link>
      )}
      {s.partenaire && (s.partenaire.photos ?? []).length > 0 && (
        <BoutonGalerie
          photos={s.partenaire.photos ?? []}
          className="self-start rounded-md border-2 border-border-strong px-2 py-1 text-xs font-semibold hover:border-coral/60"
          title={`Voir toutes les photos de ${s.partenaire.nom}`}
        >
          📷 Photos de {s.partenaire.nom.split(" ")[0]} ({(s.partenaire.photos ?? []).length})
        </BoutonGalerie>
      )}
    </div>
  );
}

// « 📷 Ses photos (N) » : toutes les photos de la personne (envoyées avec la candidature + sa fiche), en grand.
function BoutonPhotos({ r, className }: { r: Row; className?: string }) {
  const photos = r.galerie ?? [];
  if (photos.length === 0) return null;
  const nom = nomComplet(r.figurants);
  return (
    <BoutonGalerie
      photos={photos}
      className={cn("whitespace-nowrap border-2 border-border-strong text-xs font-semibold hover:border-coral/60", className)}
      title={`Voir toutes les photos de ${nom}`}
    >
      📷 Ses photos ({photos.length})
    </BoutonGalerie>
  );
}

// Met en évidence le texte cherché (sans tenir compte des accents).
function Surligne({ texte, q }: { texte: string; q: string }) {
  if (!q) return <>{texte}</>;
  const i = sansAccent(texte).indexOf(sansAccent(q));
  if (i < 0) return <>{texte}</>;
  return (
    <>
      {texte.slice(0, i)}
      <mark className="rounded bg-yellow/30 px-0.5 text-text">{texte.slice(i, i + q.length)}</mark>
      {texte.slice(i + q.length)}
    </>
  );
}

// Message de candidature : 3 lignes, « Lire tout » pour le reste.
function MessageCandidature({ message, ouvert, onToggle }: { message: string | null; ouvert: boolean; onToggle: () => void }) {
  if (!message?.trim()) return <p className="text-xs italic text-text-muted">Pas de message</p>;
  const long = message.length > 110 || message.split("\n").length > 3;
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={!long}
      aria-expanded={long ? ouvert : undefined}
      className="w-full rounded-lg border border-border-strong bg-ink px-2.5 py-1.5 text-left text-sm leading-snug text-text enabled:hover:border-coral/60"
    >
      <span className={cn("whitespace-pre-line", !ouvert && "line-clamp-3")}>💬 {message.trim()}</span>
      {long && <span className="mt-0.5 block font-medium text-coral">{ouvert ? "Réduire" : "Lire tout"}</span>}
    </button>
  );
}

function Reponses({ questions }: { questions: CandidatureSummary["questions"] }) {
  if (questions.length === 0) return null;
  return (
    <p className="flex flex-wrap gap-x-2 gap-y-0.5 text-[11px] text-text-muted">
      {questions.map((q, i) => (
        <span key={i}>
          {q.label}{" "}
          {/* Question ouverte (reponse null) : seulement la réponse écrite. */}
          {q.reponse !== null && <b className={q.reponse ? "text-turquoise" : "text-danger"}>{q.reponse ? "oui" : "non"}</b>}
          {q.precision && <span className="text-text">{q.reponse !== null ? " : " : ""}{q.precision}</span>}
        </span>
      ))}
    </p>
  );
}

export function CandidaturesTable({
  rows,
  summaries = {},
  onglets,
  projetId,
  projets,
  triIds,
  vue,
  geo = {},
  decor = null,
  recherche,
  jours,
  annonceId,
  roleCastingLie,
  etiquettes,
  etiquettesParCandidature,
  pagination,
}: {
  rows: Row[];
  summaries?: Record<string, CandidatureSummary>;
  onglets: CandidatureOnglet[];
  projetId: string | null;
  projets: { id: string; nom: string }[];
  // Toute la liste filtrée/triée (toutes pages), pour le tri rapide.
  triIds: string[];
  vue: "trombi" | "liste" | "carte";
  // Position des adresses par candidature (vue carte).
  geo?: Record<string, { lat: number | null; lng: number | null; aLocaliser: boolean }>;
  // Décor et rayon de l'annonce quand elle cible un lieu (vue carte).
  decor?: DecorCarte | null;
  recherche: string;
  jours: JourPanneau[];
  annonceId: string;
  // Rôle de casting lié à l'annonce : présélectionné à l'envoi en casting.
  roleCastingLie?: string | null;
  etiquettes: Etiquette[];
  // Étiquettes posées, par candidature.
  etiquettesParCandidature: Record<string, string[]>;
  pagination?: ReactNode;
}) {
  const router = useRouter();
  const [bulkPending, startBulk] = useTransition();
  const [, startRanger] = useTransition();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // Vrai juste après « Tout cocher » : les cases se cochent en cascade.
  const [cascade, setCascade] = useState(false);
  const [enCours, setEnCours] = useState<Set<string>>(new Set());
  const [erreur, setErreur] = useState<string | null>(null);
  const [messagesOuverts, setMessagesOuverts] = useState<Set<string>>(new Set());
  const [outil, setOutil] = useState<"envoi" | "casting" | "journee" | "etiquettes" | "reserve" | null>(null);
  // Profils cochés au moment d'ouvrir une fenêtre d'action : elle les garde
  // même une fois la sélection vidée par l'envoi, pour afficher le résultat.
  const [figee, setFigee] = useState<Row[]>([]);
  // Vue Carte : jours des profils cochés, chargés à l'ouverture de « Envoyer en booking » (null = en cours).
  const [joursCharges, setJoursCharges] = useState<Record<string, JourCandidature[]> | null>(null);
  const [joursErreur, setJoursErreur] = useState<string | null>(null);
  const [reserveInfo, setReserveInfo] = useState<{ ok: boolean; texte: string } | null>(null);
  const [nouvelleEtiquette, setNouvelleEtiquette] = useState("");
  const [etiquetteInfo, setEtiquetteInfo] = useState<{ ok: boolean; texte: string } | null>(null);
  const [triOpen, setTriOpen] = useState(false);
  const [triStart, setTriStart] = useState<string | null>(null);
  const [ecrireA, setEcrireA] = useState<Row[] | null>(null);
  // Cartes retournées au clic (message visible sans survol : iPad, téléphone).
  const [retournes, setRetournes] = useState<Set<string>>(new Set());

  const rapides = ongletsRapides(onglets);

  // Tri animé : une carte qui quitte l'onglet affiché part vers les onglets du classeur avec sa destination écrite
  // (« → ✅ Retenu »), puis la page se recharge. Rien ne bouge si l'appareil demande de réduire les animations.
  const searchParams = useSearchParams();
  const ongletAffiche = searchParams.get("onglet_id") ?? "a_trier";
  const [partants, setPartants] = useState<Map<string, string>>(new Map());
  const [rowsVus, setRowsVus] = useState(rows);
  // Candidatures déjà affichées depuis l'ouverture de la liste (toutes pages confondues) : une sélection faite sur
  // plusieurs pages garde ainsi les profils cochés sur les autres pages pour « Ajouter à un casting », les trombis, etc.
  const [connues, setConnues] = useState<Map<string, Row>>(() => new Map(rows.map((r) => [r.id, r])));
  if (rows !== rowsVus) {
    setRowsVus(rows);
    setConnues((prev) => {
      const next = new Map(prev);
      for (const r of rows) next.set(r.id, r);
      return next;
    });
    const presents = new Set(rows.map((r) => r.id));
    setPartants((prev) => (prev.size === 0 ? prev : new Map([...prev].filter(([id]) => presents.has(id)))));
  }
  const destination = (cible: string | null) => {
    if (!cible) return "📥 À trier";
    const emoji = cible === rapides.retenu?.id ? "✅ " : cible === rapides.peutEtre?.id ? "🤔 " : cible === rapides.out?.id ? "🚫 " : "";
    return `${emoji}${onglets.find((o) => o.id === cible)?.nom ?? "Onglet"}`;
  };
  const quitteLOnglet = (cible: string | null) =>
    ongletAffiche === "tous" ? cible === (rapides.out?.id ?? null) && cible !== null : (cible ?? "a_trier") !== ongletAffiche;
  async function fairePartir(ids: string[], cible: string | null) {
    if (!quitteLOnglet(cible)) return;
    await faireSortir(ids, destination(cible));
  }
  // Cartes qui quittent la liste (rangées ailleurs, mises en réserve) : elles partent avec leur destination écrite.
  async function faireSortir(ids: string[], texte: string) {
    if (ids.length === 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setPartants((prev) => {
      const next = new Map(prev);
      for (const id of ids) next.set(id, texte);
      return next;
    });
    await new Promise((fin) => setTimeout(fin, 340));
  }
  const selectableIds = rows.filter((r) => r.figurants?.id).map((r) => r.id);
  const tousCoches = selectableIds.length > 0 && selectableIds.every((id) => selected.has(id));
  // Sélection complète, y compris les profils cochés sur d'autres pages (pas seulement ceux affichés).
  const selection = Array.from(selected)
    .map((id) => rows.find((r) => r.id === id) ?? connues.get(id))
    .filter((r): r is Row => !!r?.figurants?.id);

  // Un clic sur le nom ou la photo ouvre la candidature complète en
  // fenêtre (même vue que le tri rapide, démarrée sur cette personne).
  // Cmd/Ctrl-clic ou clic molette ouvrent la page détaillée à part.
  function openFiche(e: React.MouseEvent, id: string) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    setTriStart(id);
    setTriOpen(true);
  }

  const previewItems: PreviewItem[] = rows
    .filter((r): r is Row & { figurants: NonNullable<Row["figurants"]> } => !!r.figurants)
    .map((r) => ({ id: r.figurants.id, prenom: r.figurants.prenom, nom: r.figurants.nom, ville: r.figurants.ville, portraitUrl: r.portraitUrl }));
  const previewIndex = new Map(rows.filter((r) => r.figurants?.id).map((r, i) => [r.id, i]));

  function bascule<T>(set: Set<T>, v: T) {
    const next = new Set(set);
    if (next.has(v)) next.delete(v);
    else next.add(v);
    return next;
  }

  // Un profil : re-cliquer sur son rangement actuel le renvoie dans « À trier ».
  function ouvrir(o: NonNullable<typeof outil>) {
    setFigee(selection);
    setEtiquetteInfo(null);
    setReserveInfo(null);
    setOutil(o);
    if (o === "envoi" && vue === "carte") {
      setJoursCharges(null);
      setJoursErreur(null);
      getJoursDesCandidatures(annonceId, selection.map((r) => r.id)).then((res) => {
        if (res.jours) setJoursCharges(res.jours);
        else setJoursErreur(res.error ?? "Impossible de charger les jours.");
      });
    }
  }

  function rangerUn(r: Row, ongletId: string) {
    if (enCours.has(r.id)) return;
    const cible = r.onglet_id === ongletId ? null : ongletId;
    setErreur(null);
    setEnCours((prev) => new Set(prev).add(r.id));
    startRanger(async () => {
      try {
        const res = await setCandidatureOnglet(r.id, cible);
        if (res?.error) {
          setErreur(`${nomComplet(r.figurants)} : ${res.error}`);
          return;
        }
        setSelected((prev) => {
          const next = new Set(prev);
          next.delete(r.id);
          return next;
        });
        await fairePartir([r.id], cible);
        router.refresh();
      } catch {
        setErreur("Rangement impossible pour le moment. Réessaie.");
      } finally {
        setEnCours((prev) => {
          const next = new Set(prev);
          next.delete(r.id);
          return next;
        });
      }
    });
  }

  function rangerSelection(ongletId: string | null) {
    if (bulkPending || selected.size === 0) return;
    const ids = Array.from(selected);
    setErreur(null);
    startBulk(async () => {
      try {
        const res = await setCandidaturesOngletBulk(ids, ongletId);
        if (res && "error" in res && res.error) {
          setErreur(res.error);
          return;
        }
        setSelected(new Set());
        await fairePartir(ids, ongletId);
        router.refresh();
      } catch {
        setErreur("Rangement impossible pour le moment. Réessaie.");
      }
    });
  }

  // Pose ou retire une étiquette sur toute la sélection, sans la déplacer.
  // Met la sélection de côté (réserve du projet, sur la page Bookings).
  function mettreEnReserve() {
    const ids = figee.map((r) => r.id);
    setReserveInfo(null);
    startBulk(async () => {
      const res = await mettreCandidaturesEnReserve(ids);
      if (res.error) {
        setReserveInfo({ ok: false, texte: res.error });
        return;
      }
      setReserveInfo({ ok: true, texte: `✓ ${res.n} profil${(res.n ?? 0) > 1 ? "s" : ""} en réserve.` });
      setSelected(new Set());
      await faireSortir(ids, "🗄️ Réserve");
      router.refresh();
    });
  }

  function etiqueter(e: Etiquette, pose: boolean) {
    const ids = figee.map((r) => r.id);
    setEtiquetteInfo(null);
    startBulk(async () => {
      const res = await setEtiquettesBulk(ids, e.id, pose);
      if (res.error) setEtiquetteInfo({ ok: false, texte: res.error });
      else {
        setEtiquetteInfo({
          ok: true,
          texte: `✓ « ${e.nom} » ${pose ? "posée sur" : "retirée de"} ${res.n} profil${(res.n ?? 0) > 1 ? "s" : ""}.`,
        });
      }
    });
  }

  function etiquetterNouvelle() {
    const nom = nouvelleEtiquette.trim();
    if (!nom) return;
    setEtiquetteInfo(null);
    startBulk(async () => {
      const cree = await creerEtiquette(annonceId, nom);
      if (cree.error || !cree.etiquette) {
        setEtiquetteInfo({ ok: false, texte: cree.error ?? "Création impossible." });
        return;
      }
      const res = await setEtiquettesBulk(figee.map((r) => r.id), cree.etiquette.id, true);
      if (res.error) setEtiquetteInfo({ ok: false, texte: res.error });
      else {
        setNouvelleEtiquette("");
        setEtiquetteInfo({
          ok: true,
          texte: `✓ « ${cree.etiquette.nom} » posée sur ${res.n} profil${(res.n ?? 0) > 1 ? "s" : ""}.`,
        });
      }
    });
  }

  function apresEnvoi() {
    // La fenêtre reste ouverte : la confirmation reste lisible, on la ferme à la main.
    setSelected(new Set());
    router.refresh();
  }

  function boutonsRanger(r: Row, large = false) {
    const boutons = [
      { onglet: rapides.retenu, emoji: "✅", titre: "Retenir", on: "border-turquoise bg-turquoise/20" },
      { onglet: rapides.peutEtre, emoji: "🤔", titre: "Peut-être", on: "border-yellow bg-yellow/20" },
      { onglet: rapides.out, emoji: "🚫", titre: "OUT (la personne est prévenue dans son espace)", on: "border-danger bg-danger/20" },
    ].filter((b) => b.onglet);
    return (
      <div className={cn("grid gap-1.5", large ? "grid-cols-3" : "w-32 grid-cols-3")}>
        {boutons.map((b) => {
          const actif = r.onglet_id === b.onglet!.id;
          return (
            <button
              key={b.onglet!.id}
              type="button"
              disabled={enCours.has(r.id)}
              onClick={() => rangerUn(r, b.onglet!.id)}
              title={actif ? `${b.titre} — re-cliquer pour remettre dans « À trier »` : b.titre}
              aria-label={b.titre}
              aria-pressed={actif}
              className={cn(
                "rounded-lg border-2 py-1 text-base transition-colors disabled:opacity-40",
                actif ? b.on : "border-border-strong bg-ink hover:border-coral/60"
              )}
            >
              {b.emoji}
            </button>
          );
        })}
      </div>
    );
  }

  const meta = (r: Row) =>
    [summaries[r.id]?.age != null && `${summaries[r.id].age} ans`, r.figurants?.ville].filter(Boolean).join(" · ") || "—";

  const joursEnAttente = vue === "carte" && !joursCharges && !joursErreur;
  const panneau = jours.length > 0 && projetId && (
    joursErreur ? (
      <p className="text-sm text-danger" role="alert">{joursErreur}</p>
    ) : joursEnAttente ? (
      <Squelette n={4} />
    ) : (
      <JoursPanneau
        jours={jours}
        projetId={projetId}
        selection={figee.map((r) => ({ id: r.id, nom: nomComplet(r.figurants), jours: joursCharges?.[r.id] ?? summaries[r.id]?.jours ?? [] }))}
        onEnvoye={apresEnvoi}
      />
    )
  );

  return (
    <div className="flex flex-col gap-4 xl:flex-row xl:items-start">
      {projetId && <FonctionsDatalist id={`fonctions-projet-${projetId}`} projetId={projetId} />}
      {/* Place sous la liste pour que la fenêtre d'actions flottante ne cache pas les dernières cartes. */}
      <div className={cn("flex min-w-0 flex-1 flex-col gap-3", selected.size > 0 && "pb-56")}>
        {/* Barre du haut : tout cocher et tri un par un. Les actions sur la sélection sont dans la fenêtre flottante en
            bas de l'écran (comme dans Casting), toujours visible tant que des profils sont cochés. */}
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border-2 border-border-strong bg-ink px-3 py-2.5 shadow-sm">
          {selectableIds.length > 0 && (
            <Button
              type="button"
              variant="secondary"
              taille="petit"
              onClick={() => {
                setCascade(!tousCoches);
                setSelected(tousCoches ? new Set() : new Set(selectableIds));
              }}
            >
              {tousCoches ? "Tout décocher" : "Tout cocher"} ({selectableIds.length})
            </Button>
          )}
          <span className="text-sm text-text">
            {selected.size > 0
              ? `${selected.size} sélectionné${selected.size > 1 ? "·es" : "·e"} : les actions sont en bas de l'écran.`
              : "Coche des profils (case en haut à gauche de la photo) pour les ranger, leur écrire ou les envoyer en booking, ou change la place d'un profil depuis sa carte (📍)."}
          </span>
          <span className="flex-1" />
          {triIds.length > 0 && (
            <Button
              type="button"
              taille="petit"
              onClick={() => {
                setTriStart(null);
                setTriOpen(true);
              }}
            >
              ⚡ Trier un par un ({triIds.length})
            </Button>
          )}
        </div>

        {selected.size > 0 && (
          <div className="barre-montee pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-3">
            <div
              role="region"
              aria-label="Actions sur la sélection"
              className="pointer-events-auto flex max-h-[50vh] w-full max-w-5xl flex-col gap-2.5 overflow-y-auto rounded-2xl border-2 border-text bg-ink px-4 py-3 shadow-xl"
            >
              <div className="flex flex-wrap items-center gap-2">
                <b className="text-base">
                  {selected.size} sélectionné{selected.size > 1 ? "·es" : "·e"}
                </b>
                <span className="text-sm text-text-muted">Ranger dans :</span>
                <button
                  type="button"
                  disabled={bulkPending}
                  onClick={() => rangerSelection(null)}
                  className="rounded-full border-2 border-border-strong px-3 py-1.5 text-sm font-medium hover:border-text"
                >
                  📥 À trier
                </button>
                {onglets.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    disabled={bulkPending}
                    onClick={() => rangerSelection(o.id)}
                    className={cn("rounded-full border-2 px-3 py-1.5 text-sm font-medium transition-colors", TONE_CLASSES[o.couleur])}
                  >
                    {emojiOnglet(o)} {o.nom}
                  </button>
                ))}
                <span className="flex-1" />
                <Button type="button" variant="ghost" onClick={() => setSelected(new Set())}>
                  Annuler
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-2 border-t border-border pt-2.5">
                {jours.length > 0 && (
                  <Button type="button" variant="turquoise" onClick={() => ouvrir("envoi")}>
                    📋 Envoyer en booking
                  </Button>
                )}
                <Button type="button" variant="secondary" onClick={() => setEcrireA(selection)}>
                  💬 Message
                </Button>
                <Button type="button" variant="secondary" onClick={() => ouvrir("casting")}>
                  🎭 Ajouter au casting
                </Button>
                <AjouterContactsMac
                  demande={() => ({ type: "profils", figurantIds: selection.map((r) => r.figurants!.id), projetId })}
                />
                <Button type="button" variant="secondary" onClick={() => ouvrir("etiquettes")}>
                  🏷️ Étiqueter
                </Button>
                <Button type="button" variant="secondary" onClick={() => ouvrir("reserve")}>
                  🗄️ Mettre en réserve
                </Button>
                <AnchorButton
                  variant="secondary"
                  href={`/candidatures/documents/trombis?annonce_id=${encodeURIComponent(annonceId)}&ids=${selection.map((r) => r.id).join(",")}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  🖼️ Trombi
                </AnchorButton>
                <AnchorButton
                  variant="secondary"
                  href={`/candidatures/documents/fiches?annonce_id=${encodeURIComponent(annonceId)}&ids=${selection.map((r) => r.id).join(",")}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  📏 Fiches mensuration
                </AnchorButton>
                <Button type="button" variant="secondary" onClick={() => ouvrir("journee")}>
                  📋 Booking sur une autre date
                </Button>
              </div>
            </div>
          </div>
        )}

        {outil === "reserve" && (
          <Modale titre="🗄️ Mettre en réserve" sousTitre={`${figee.length} profil${figee.length > 1 ? "s" : ""}`} onClose={() => setOutil(null)} bloquee={bulkPending}>
            {reserveInfo?.ok ? (
              <>
                <p className="text-sm font-medium text-turquoise">{reserveInfo.texte}</p>
                <div className="flex justify-end">
                  <Button type="button" onClick={() => setOutil(null)}>
                    Fermer
                  </Button>
                </div>
              </>
            ) : (
              <>
                <p className="text-sm text-text-muted">
                  Ils quittent cette liste et rejoignent la <b>Réserve</b> du projet (bouton <b>🗄️ Réserve</b> de la page
                  Bookings), avec l&apos;annonce où ils ont postulé et leurs dispos, pour les recontacter plus tard.
                </p>
                {reserveInfo && <p className="text-sm text-danger">{reserveInfo.texte}</p>}
                <div className="flex flex-wrap justify-end gap-2">
                  <Button type="button" variant="ghost" onClick={() => setOutil(null)}>
                    Annuler
                  </Button>
                  <Button type="button" disabled={bulkPending} onClick={mettreEnReserve}>
                    {bulkPending ? "…" : "Confirmer la mise en réserve"}
                  </Button>
                </div>
              </>
            )}
          </Modale>
        )}

        {outil === "etiquettes" && (
          <Modale titre="🏷️ Étiqueter" sousTitre={`${figee.length} profil${figee.length > 1 ? "s" : ""}` + " (sans les déplacer)"} onClose={() => setOutil(null)} bloquee={bulkPending}>
            {etiquettes.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {etiquettes.map((e) => (
                  <span key={e.id} className="flex items-center overflow-hidden rounded-full border border-border-strong text-sm font-medium">
                    <span className="px-3 py-1.5">{e.nom}</span>
                    <button
                      type="button"
                      disabled={bulkPending}
                      onClick={() => etiqueter(e, true)}
                      className="border-l border-border-strong px-2.5 py-1.5 text-turquoise hover:bg-turquoise/10 disabled:opacity-50"
                      title={`Poser « ${e.nom} » sur la sélection`}
                    >
                      ＋ Poser
                    </button>
                    <button
                      type="button"
                      disabled={bulkPending}
                      onClick={() => etiqueter(e, false)}
                      className="border-l border-border-strong px-2.5 py-1.5 text-danger hover:bg-danger/10 disabled:opacity-50"
                      title={`Retirer « ${e.nom} » de la sélection`}
                    >
                      − Retirer
                    </button>
                  </span>
                ))}
              </div>
            )}
            <div className="flex items-center gap-2">
              <input
                value={nouvelleEtiquette}
                onChange={(e) => setNouvelleEtiquette(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    etiquetterNouvelle();
                  }
                }}
                placeholder="Nouvelle étiquette (ex. Vélo)"
                maxLength={40}
                className="min-w-0 flex-1 rounded-lg border border-border-strong bg-ink px-3 py-2 text-sm outline-none focus:border-coral"
              />
              <Button type="button" variant="secondary" disabled={bulkPending || !nouvelleEtiquette.trim()} onClick={etiquetterNouvelle}>
                Créer et poser
              </Button>
            </div>
            {etiquetteInfo && (
              <p className={cn("text-sm", etiquetteInfo.ok ? "font-medium text-turquoise" : "text-danger")}>{etiquetteInfo.texte}</p>
            )}
            <div className="flex justify-end">
              <Button type="button" onClick={() => setOutil(null)}>
                Terminé
              </Button>
            </div>
          </Modale>
        )}

        {outil === "envoi" && panneau && (
          <Modale titre="📋 Envoyer en booking" sousTitre={`${figee.length} profil${figee.length > 1 ? "s" : ""}`} onClose={() => setOutil(null)} large>
            <div className="grid gap-3 md:grid-cols-2 [&>div]:contents [&>div>p]:col-span-full">{panneau}</div>
          </Modale>
        )}

        {outil === "casting" && (
          <Modale titre="🎭 Ajouter au casting" sousTitre={`${figee.length} profil${figee.length > 1 ? "s" : ""}`} onClose={() => setOutil(null)}>
            {figee.some((r) => summaries[r.id]?.partenaire) && (
              <ul className="flex flex-col gap-1 rounded-lg border border-border bg-ink-raised-2 px-3 py-2 text-sm" aria-label="Couples">
                {figee
                  .filter((r) => summaries[r.id]?.partenaire)
                  .map((r) => (
                    <li key={r.id}>
                      👫 <span className="font-medium">{nomComplet(r.figurants)}</span> avec{" "}
                      <span className="font-medium">{summaries[r.id]!.partenaire!.nom}</span>
                    </li>
                  ))}
              </ul>
            )}
            <AddToCastingBar
              figurantIds={Array.from(new Set(figee.map((r) => r.figurants!.id)))}
              candidatureIdByFigurant={Object.fromEntries(figee.map((r) => [r.figurants!.id, r.id]))}
              projets={projets}
              projetParDefaut={projetId ?? undefined}
              roleParDefaut={roleCastingLie ?? undefined}
              onDone={apresEnvoi}
            />
          </Modale>
        )}

        {outil === "journee" && (
          <Modale titre="📋 Envoyer en booking sur une autre date" sousTitre={`${figee.length} profil${figee.length > 1 ? "s" : ""}`} onClose={() => setOutil(null)}>
            <AddToJourneeBar
              fonctionFacultative
              figurantIds={Array.from(new Set(figee.map((r) => r.figurants!.id)))}
              candidatureIdByFigurant={Object.fromEntries(figee.map((r) => [r.figurants!.id, r.id]))}
              candidatureProjectByFigurant={Object.fromEntries(
                figee.map((r) => [r.figurants!.id, r.annonces?.projet_id ?? ""])
              )}
              projets={projets}
              onDone={apresEnvoi}
            />
          </Modale>
        )}

        {erreur && (
          <Modale titre="Action impossible" onClose={() => setErreur(null)}>
            <p role="alert" className="text-sm text-danger">{erreur}</p>
            <div className="flex justify-end">
              <Button type="button" onClick={() => setErreur(null)}>
                Fermer
              </Button>
            </div>
          </Modale>
        )}

        {vue === "carte" ? (
          <CarteCandidatures
            lignes={rows
              .filter((r) => r.figurants?.id)
              .map((r) => ({
                id: r.id,
                figurantId: r.figurants!.id,
                nom: nomComplet(r.figurants),
                meta: meta(r),
                portraitUrl: r.portraitUrl ?? null,
                lat: geo[r.id]?.lat ?? null,
                lng: geo[r.id]?.lng ?? null,
                aLocaliser: geo[r.id]?.aLocaliser ?? false,
              }))}
            decor={decor}
            selected={selected}
            onToggle={(id) => setSelected((prev) => bascule(prev, id))}
            onSelectMany={(ids) => setSelected((prev) => new Set([...prev, ...ids]))}
            onOuvrir={(id) => {
              setTriStart(id);
              setTriOpen(true);
            }}
          />
        ) : vue === "trombi" ? (
          <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(15rem,1fr))]">
            {rows.map((r, index) => {
              const s = summaries[r.id];
              const coche = selected.has(r.id);
              return (
                <div
                  key={r.id}
                  data-envol={r.figurants?.id}
                  style={cascade ? { transitionDelay: `${Math.min(index * 30, 360)}ms` } : undefined}
                  className={cn(
                    "carte-survol relative flex flex-col gap-2 rounded-2xl border-2 p-2.5 shadow-sm transition-colors",
                    coche ? "border-coral bg-coral/10" : "border-border-strong bg-ink",
                    partants.has(r.id) ? "carte-partante" : enCours.has(r.id) && "opacity-50"
                  )}
                >
                  {partants.has(r.id) && (
                    <span className="absolute inset-x-3 top-1/3 z-20 rounded-lg border-2 border-border-strong bg-ink px-2 py-1.5 text-center text-sm font-semibold text-text shadow-lg">
                      → {partants.get(r.id)}
                    </span>
                  )}
                  <CaseSelection
                    coche={coche}
                    disabled={!r.figurants?.id}
                    onToggle={() => {
                      setCascade(false);
                      setSelected((prev) => bascule(prev, r.id));
                    }}
                    nom={nomComplet(r.figurants)}
                    delaiMs={cascade ? Math.min(index * 30, 360) : 0}
                  />
                  {previewIndex.has(r.id) && (
                    <PreviewButton
                      items={previewItems}
                      index={previewIndex.get(r.id)!}
                      className="absolute right-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-full border-2 border-text bg-white text-base shadow-md hover:bg-ink"
                    />
                  )}
                  {/* La photo se retourne (survol à la souris, ou bouton
                      « 💬 Lire le message » sur iPad / téléphone) : au dos,
                      le message en entier et les réponses aux questions. */}
                  {(() => {
                    const retourne = retournes.has(r.id);
                    const message = s?.message?.trim() ?? "";
                    const aLire = !!message || (s?.questions.length ?? 0) > 0;
                    return (
                      <>
                        <div className="group relative aspect-[4/5] w-full [perspective:1000px]">
                          <div
                            className={cn(
                              "relative h-full w-full transition-transform duration-500 [transform-style:preserve-3d]",
                              retourne ? "[transform:rotateY(180deg)]" : "[@media(hover:hover)]:group-hover:[transform:rotateY(180deg)]"
                            )}
                          >
                            <Link
                              href={`/candidatures/${r.id}`}
                              onClick={(e) => openFiche(e, r.id)}
                              aria-label={`Ouvrir la fiche de ${nomComplet(r.figurants)}${message ? " (message)" : ""}`}
                              className="absolute inset-0 overflow-hidden rounded-lg bg-ink-raised-2 [backface-visibility:hidden]"
                            >
                              {r.portraitUrl ? (
                                <Image src={r.portraitUrl} alt="" fill sizes="(max-width: 640px) 100vw, 320px" className="object-cover" />
                              ) : (
                                <span className="absolute inset-0 flex items-center justify-center px-3 text-center text-sm font-medium text-text-muted">
                                  Pas de photo
                                </span>
                              )}
                            </Link>
                            <div
                              className={cn(
                                "absolute inset-0 flex flex-col gap-2 overflow-hidden rounded-lg border border-border-strong bg-ink p-3 text-left [backface-visibility:hidden] [transform:rotateY(180deg)]",
                                retourne ? "pointer-events-auto" : "pointer-events-none [@media(hover:hover)]:group-hover:pointer-events-auto"
                              )}
                            >
                              <p className="-mt-1 flex h-10 shrink-0 items-center justify-center px-10 text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                                💬 Message
                              </p>
                              {message ? (
                                <p className="min-h-0 flex-1 overflow-y-auto whitespace-pre-line break-words pr-1 text-sm leading-relaxed text-text">
                                  {message}
                                </p>
                              ) : (
                                <p className="flex-1 text-sm italic text-text-muted">Pas de message.</p>
                              )}
                              {(s?.questions ?? []).length > 0 && (
                                <div className="flex max-h-[45%] shrink-0 flex-col gap-1 overflow-y-auto border-t border-border pt-1.5">
                                  {(s?.questions ?? []).map((q, i) => (
                                    <div key={i} className="flex items-start justify-between gap-2 text-xs leading-snug">
                                      <span className="min-w-0 break-words text-text-muted">{q.label}</span>
                                      <b className={cn("shrink-0 text-right", q.reponse === null ? "text-text" : q.reponse ? "text-turquoise" : "text-danger")}>
                                        {q.reponse !== null && (q.reponse ? "Oui" : "Non")}
                                        {q.precision && <span className="block font-normal text-text">{q.precision}</span>}
                                      </b>
                                    </div>
                                  ))}
                                </div>
                              )}
                              <ButtonLink variant="ghost" taille="petit"
                                href={`/candidatures/${r.id}`}
                                onClick={(e) => openFiche(e, r.id)}
                              >
                                Vue complète →
                              </ButtonLink>
                            </div>
                          </div>
                        </div>
                        {(aLire || (r.galerie ?? []).length > 0) && (
                          <div className="flex flex-wrap gap-1.5">
                            {aLire && (
                              <button
                                type="button"
                                onClick={() => setRetournes((prev) => bascule(prev, r.id))}
                                aria-pressed={retourne}
                                className={cn(
                                  "flex-1 whitespace-nowrap rounded-lg border px-2 py-1.5 text-xs font-medium",
                                  retourne ? "border-coral bg-coral/15 text-coral" : "border-border-strong hover:border-coral/60"
                                )}
                              >
                                {retourne ? "↩ Revoir la photo" : message ? "💬 Lire le message" : "Voir les réponses"}
                              </button>
                            )}
                            <BoutonPhotos r={r} className="flex-1 rounded-lg px-2 py-1.5" />
                          </div>
                        )}
                      </>
                    );
                  })()}
                  <div className="flex flex-col gap-0.5">
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        href={`/candidatures/${r.id}`}
                        onClick={(e) => openFiche(e, r.id)}
                        className="min-w-0 break-words text-base font-semibold leading-tight hover:text-coral"
                      >
                        <Surligne texte={r.figurants ? nomComplet(r.figurants) : "—"} q={recherche} />
                      </Link>
                      {r.figurants && (
                        <button
                          type="button"
                          onClick={() => setEcrireA([r])}
                          title={`Écrire à ${nomComplet(r.figurants)}`}
                          aria-label={`Écrire à ${nomComplet(r.figurants)}`}
                          className="shrink-0 rounded-full border border-border-strong px-2 py-0.5 text-xs hover:border-coral/60"
                        >
                          💬
                        </button>
                      )}
                    </div>
                    <span className="text-sm text-text-muted">{meta(r)}</span>
                    {recherche && r.figurants?.email && (
                      <span className="truncate text-xs text-text-muted">
                        <Surligne texte={r.figurants.email} q={recherche} />
                      </span>
                    )}
                    <ProfilsEtPartenaire s={s} />
                    <HabitueBadge tournages={s?.tournages ?? 0} className="mt-0.5 self-start" />
                    <AlerteDistanceBadge alerte={s?.alerteDistance} className="mt-0.5 self-start" />
                  </div>
                  <RangementCarte
                    candidatureId={r.id}
                    annonceId={annonceId}
                    ongletId={r.onglet_id}
                    onglets={onglets}
                    etiquettes={etiquettes}
                    poses={etiquettesParCandidature[r.id] ?? []}
                  />
                  <JourChips candidatureId={r.id} jours={s?.jours ?? []} />
                  <div className="mt-auto">
                    {boutonsRanger(r, true)}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border-2 border-border-strong bg-ink shadow-sm">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-text-muted">
                  <th className="w-10 px-3 py-2.5">
                    <input
                      type="checkbox"
                      checked={tousCoches}
                      onChange={() => setSelected(tousCoches ? new Set() : new Set(selectableIds))}
                      aria-label="Tout cocher"
                      className="h-4 w-4 accent-coral"
                    />
                  </th>
                  <th className="px-3 py-2.5 font-medium">Nom</th>
                  <th className="px-3 py-2.5 font-medium">Âge · ville</th>
                  <th className="px-3 py-2.5 font-medium">Message</th>
                  <th className="px-3 py-2.5 font-medium">Place · étiquettes · jours</th>
                  <th className="px-3 py-2.5 font-medium">Réponses</th>
                  <th className="px-3 py-2.5 font-medium">Ranger</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const s = summaries[r.id];
                  return (
                    <tr
                      key={r.id}
                      data-envol={r.figurants?.id}
                      className={cn(
                        "border-b border-border align-top last:border-0",
                        selected.has(r.id) && "bg-coral/10",
                        partants.has(r.id) ? "carte-partante" : enCours.has(r.id) && "opacity-50"
                      )}
                    >
                      <td className="px-3 py-2.5">
                        <input
                          type="checkbox"
                          checked={selected.has(r.id)}
                          disabled={!r.figurants?.id}
                          onChange={() => setSelected((prev) => bascule(prev, r.id))}
                          aria-label={`Sélectionner ${nomComplet(r.figurants)}`}
                          className="h-4 w-4 accent-coral"
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-start gap-2">
                          <Link
                            href={`/candidatures/${r.id}`}
                            onClick={(e) => openFiche(e, r.id)}
                            className="relative h-12 w-10 shrink-0 overflow-hidden rounded-md bg-ink-raised-2"
                          >
                            {r.portraitUrl && <Image src={r.portraitUrl} alt="" fill sizes="40px" className="object-cover" />}
                          </Link>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <Link
                                href={`/candidatures/${r.id}`}
                                onClick={(e) => openFiche(e, r.id)}
                                className="font-semibold hover:text-coral"
                              >
                                <Surligne texte={r.figurants ? nomComplet(r.figurants) : "—"} q={recherche} />
                              </Link>
                              <ContactIcons telephone={r.figurants?.telephone} email={r.figurants?.email} variant="inline" />
                              {r.figurants && (
                                <button
                                  type="button"
                                  onClick={() => setEcrireA([r])}
                                  title={`Écrire à ${nomComplet(r.figurants)}`}
                                  aria-label={`Écrire à ${nomComplet(r.figurants)}`}
                                  className="rounded-full border border-border-strong px-2 py-0.5 text-xs hover:border-coral/60"
                                >
                                  💬
                                </button>
                              )}
                              <BoutonPhotos r={r} className="rounded-full px-2 py-0.5" />
                              {previewIndex.has(r.id) && <PreviewButton items={previewItems} index={previewIndex.get(r.id)!} />}
                            </div>
                            {r.figurants?.email && (
                              <div className="truncate text-xs text-text-muted">
                                <Surligne texte={r.figurants.email} q={recherche} />
                              </div>
                            )}
                            <ProfilsEtPartenaire s={s} />
                            <HabitueBadge tournages={s?.tournages ?? 0} className="mt-1 inline-block" />
                            <AlerteDistanceBadge alerte={s?.alerteDistance} className="mt-1" />
                                  </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-text-muted">{meta(r)}</td>
                      <td className="min-w-[14rem] max-w-[22rem] px-3 py-2.5">
                        <MessageCandidature
                          message={s?.message ?? null}
                          ouvert={messagesOuverts.has(r.id)}
                          onToggle={() => setMessagesOuverts((prev) => bascule(prev, r.id))}
                        />
                      </td>
                      <td className="min-w-[11rem] px-3 py-2.5">
                        <div className="flex flex-col gap-1.5">
                          <RangementCarte
                            candidatureId={r.id}
                            annonceId={annonceId}
                            ongletId={r.onglet_id}
                            onglets={onglets}
                            etiquettes={etiquettes}
                            poses={etiquettesParCandidature[r.id] ?? []}
                          />
                          <JourChips candidatureId={r.id} jours={s?.jours ?? []} />
                        </div>
                      </td>
                      <td className="min-w-[8rem] px-3 py-2.5">
                        <Reponses questions={s?.questions ?? []} />
                      </td>
                      <td className="px-3 py-2.5">
                        {boutonsRanger(r)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {pagination}
      </div>

      {ecrireA && ecrireA.length > 0 && (
        <MessageCandidatures destinataires={ecrireA} onClose={() => setEcrireA(null)} />
      )}

      {triOpen && (
        <TriRapide
          ids={triIds}
          startId={triStart ?? undefined}
          onglets={onglets}
          onClose={() => {
            setTriOpen(false);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
