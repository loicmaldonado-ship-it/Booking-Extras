"use client";

import { lancerVagueCoches } from "@/components/ui/effets";
import { SelectMenu } from "@/components/ui/menu-choix";
import { AVIS_LIBELLES, AVIS_ORDRE, AVIS_SYMBOLES, type Avis } from "@/lib/casting/avis";
import { AVIS_STYLE } from "@/components/casting/avis-reel";
import type { GalleryPhoto } from "@/components/ui/zoomable-image";
import { useEffect, useRef, useState, useTransition } from "react";
import { ActionsSelectionRole, type PoigneeActionsSelection } from "@/components/casting/actions-selection-role";
import { Card, Badge } from "@/components/ui/card";
import { Modale } from "@/components/ui/modale";
import { Button } from "@/components/ui/button";
import {
  setCastingRolePosition,
  updateAllCastingEntriesVisiblePartage,
  updateCastingRoleVisiblePartage,
} from "@/lib/casting/actions";
import { marquerSelftapeVue } from "@/lib/casting/selftapes-vues-actions";
import { noterOuverte, useOuvertes } from "@/components/casting/selftapes-vues";
import { cn } from "@/lib/cn";
import { formatDateLong } from "@/lib/format-date";
import { CastingEntryManageCard } from "@/components/casting/casting-entry-manage-card";
import { FicheProfil } from "@/components/casting/vue-globale-fiche";
import type { SuiviCarte } from "@/components/messages/dernier-echange";
import { nomComplet } from "@/lib/noms";
import type { AvisReel } from "@/lib/casting/avis";
import type { PreviewItem } from "@/components/figurants/figurant-preview-modal";
import { CastingRoleForm } from "@/components/casting/casting-role-form";
import { SupprimerRole } from "@/components/casting/supprimer-role";
import { QuickAddFigurantCasting } from "@/components/casting/quick-add-figurant-casting";
import { AjoutRapideCasting } from "@/components/casting/ajout-rapide-casting";
import { AjoutDepuisAnnonce } from "@/components/casting/ajout-depuis-annonce";
import {
  CATEGORIE_CACHET_LABELS,
  CASTING_MODE_LABELS,
  formatTournageLabel,
  castingStatutLabel,
  type CastingRole,
  type CastingEntry,
} from "@/lib/casting/types";
import type { BookingStatut } from "@/lib/bookings/types";
import type { CastingEntryPhoto } from "@/lib/casting/data";
import type { PhotoVignette } from "@/lib/casting/vignette";
import { type MessageTemplate } from "@/lib/templates/types";
import { grouperParMode, grouperParPartie, grouperParStatut, selftapeEnvoyee, type Rangement } from "@/lib/casting/rangement";
import type { PresentielJourneeAvecCreneaux, PresentielAssignment } from "@/lib/casting-presentiel/journees";
import type { Homonymes } from "@/lib/casting/homonymes";
import { ordonnerPhotos } from "@/lib/casting/ordre-photos";
import { COMPARER_MAX, peutComparer } from "@/lib/casting/casting-plus-regles";
import { ComparerProfils, type ProfilCompare } from "@/components/casting/comparer-profils";
import { computeAge } from "@/lib/documents/fields";

// Pastille de couleur d'un statut (mêmes tons que les statuts de Bookings).
const PASTILLE_TON: Record<string, string> = {
  default: "bg-border-strong",
  coral: "bg-coral",
  turquoise: "bg-turquoise",
  confirme: "bg-turquoise",
  yellow: "bg-yellow",
  danger: "bg-danger",
  indispo: "bg-danger",
  orange: "bg-[#c2410c]",
  bleu: "bg-[#1e3a8a]",
  rougePale: "bg-[#f4a3a3]",
  jaune: "bg-[#facc15]",
  violet: "bg-[#6d28d9]",
};

export function CastingRoleSection({
  projetId,
  projetNom,
  origin,
  signature,
  role,
  entries,
  vignetteByEntry,
  photosVignetteByEntry,
  photosPartenaireByEntry,
  videoUrlsByEntry,
  entryPhotosByEntry,
  templates,
  presentielJournees,
  presentielAssignments,
  avisReelByEntry,
  commentairesReelByEntry,
  origineByEntry,
  homonymesByEntry,
  indisposByEntry,
  suiviByEntry,
  aRegarder = [],
  position,
  defaultOpen = false,
}: {
  projetId: string;
  projetNom: string;
  origin: string;
  signature: string;
  role: CastingRole;
  entries: CastingEntry[];
  vignetteByEntry: Map<string, string | null>;
  photosVignetteByEntry: Map<string, PhotoVignette[]>;
  photosPartenaireByEntry?: Map<string, GalleryPhoto[]>;
  videoUrlsByEntry: Map<string, { path: string; url: string; label: string }[]>;
  entryPhotosByEntry: Map<string, CastingEntryPhoto[]>;
  templates: MessageTemplate[];
  presentielJournees: PresentielJourneeAvecCreneaux[];
  presentielAssignments: Map<string, PresentielAssignment>;
  // Retour du·de la réal (lien réal) par profil.
  avisReelByEntry: Record<string, AvisReel[]>;
  commentairesReelByEntry: Record<string, number>;
  // D'où vient le profil : « 🤝 Proposé·e par … », « ➕ Ajouté·e par … ».
  origineByEntry?: Record<string, string>;
  // Fiche sans compte qui porte le même nom qu'un profil de la base : signalée sur la carte.
  homonymesByEntry?: Record<string, Homonymes>;
  // « Indisponible le 14/01 » par profil : indisponibilités déclarées pendant les dates de tournage du rôle.
  indisposByEntry?: Record<string, string>;
  // Dernier échange et adresse mail qui ne marche pas, par profil.
  suiviByEntry?: Record<string, SuiviCarte>;
  // Selftapes que la personne connectée n'a pas encore ouvertes.
  aRegarder?: string[];
  // Position 1-indexée dans l'ordre d'affichage actuel du projet — pas
  // juste role.ordre brut (qui peut être décalé/non contigu) : ce que le
  // champ numéro doit montrer et permettre de changer directement.
  position: number;
  // Ouvert dès l'affichage (depuis la liste compacte des rôles).
  defaultOpen?: boolean;
}) {
  const [collapsed, setCollapsed] = useState(!defaultOpen);
  const [calibrateOpen, setCalibrateOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // Fenêtre « 🎬 Vidéos / photos » ouverte depuis une carte (17/12/2026) : tenue ici plutôt que dans la carte, pour
  // rester ouverte quand la carte change de partie (montrée au réal, selftape reçue…).
  const [medias, setMedias] = useState<{ entryId: string; nom: string } | null>(null);
  // « ⚖️ Comparer » : 2 à 4 profils cochés, côte à côte dans une fenêtre.
  const [comparer, setComparer] = useState(false);
  // La barre de sélection (messages, statut, booking…) : ActionsSelectionRole, partagée avec la vue globale.
  const actions = useRef<PoigneeActionsSelection>(null);
  // Rangement des profils : par statut (défaut, du plus urgent au plus avancé) ou par ordre alphabétique, avec un filtre
  // sur un statut. Le choix de rangement est mémorisé sur cet ordinateur (confort d'affichage, jamais indispensable).
  // Par défaut (16/12/2026) : « Lien réal / selftape », comme la vue globale. Nouvelle clé de mémoire : le nouveau
  // rangement s'applique une première fois à tout le monde, puis chaque ordinateur retient son choix.
  const [rangement, setRangement] = useState<Rangement>("reel");
  const [seulementEnvoyees, setSeulementEnvoyees] = useState(false);
  const [statutFiltre, setStatutFiltre] = useState<BookingStatut | null>(null);
  // « Avis du réal » (27/12/2026) : ne garder que les profils notés Oui, Peut-être ou Non sur le lien réal.
  const [avisFiltre, setAvisFiltre] = useState<Avis | null>(null);
  useEffect(() => {
    try {
      const memo = window.localStorage.getItem("casting-rangement-v2");
      // Lecture du stockage après le premier rendu (sinon le serveur et le navigateur afficheraient deux ordres différents).
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (memo === "reel" || memo === "statut" || memo === "nom" || memo === "mode") setRangement(memo);
    } catch {
      /* stockage indisponible : on garde le rangement par défaut */
    }
  }, []);
  function choisirRangement(r: Rangement) {
    setRangement(r);
    try {
      window.localStorage.setItem("casting-rangement-v2", r);
    } catch {
      /* ignoré */
    }
  }


  const ouvertes = useOuvertes();
  // Vidéo lancée dans « ⚖️ Comparer » : comptée comme regardée, comme dans la fenêtre « 🎬 Vidéos / photos ».
  function regarder(entryId: string) {
    const envoiDu = entries.find((e) => e.id === entryId)?.submitted_at;
    if (!envoiDu || ouvertes.get(entryId) === envoiDu) return;
    noterOuverte(entryId, envoiDu);
    marquerSelftapeVue(entryId).catch(() => {});
  }
  const submitted = entries.filter((e) => e.submitted_at).length;

  // Profils affichés : filtrés sur un statut si demandé, puis rangés par statut ou par nom. L'aperçu (flèches
  // précédent / suivant) suit exactement l'ordre affiché.
  // Les 14 statuts sont toujours proposés (même sans profil) : on peut ranger ou filtrer sur n'importe lequel.
  // « 🎥 Selftapes envoyées » : ne garder que celles et ceux qui ont envoyé (13/12/2026). S'il n'y en a plus, le
  // filtre retombe tout seul.
  const nbEnvoyees = entries.filter(selftapeEnvoyee).length;
  const filtreEnvoyees = seulementEnvoyees && nbEnvoyees > 0;
  const aCetAvis = (e: CastingEntry, a: Avis) => (avisReelByEntry[e.id] ?? []).some((x) => x.avis === a);
  const nbAvis = Object.fromEntries(AVIS_ORDRE.map((a) => [a, entries.filter((e) => aCetAvis(e, a)).length])) as Record<Avis, number>;
  const filtreAvis = avisFiltre && nbAvis[avisFiltre] > 0 ? avisFiltre : null;
  const entriesVues = entries.filter((e) => (!filtreEnvoyees || selftapeEnvoyee(e)) && (!filtreAvis || aCetAvis(e, filtreAvis)));
  const groupesTous = grouperParStatut(entriesVues, { tousLesStatuts: true });
  const filtreActif = statutFiltre && groupesTous.some((g) => g.statut === statutFiltre) ? statutFiltre : null;
  const visibles = filtreActif ? entriesVues.filter((e) => e.statut === filtreActif) : entriesVues;
  // Un statut sans personne n'est pas affiché (sauf si on l'a choisi dans « Voir », pour dire qu'il est vide).
  const groupes =
    rangement === "statut"
      ? (filtreActif ? groupesTous.filter((g) => g.statut === filtreActif) : groupesTous.filter((g) => g.entries.length > 0)).map((g) => ({
          cle: g.statut as string,
          label: g.label,
          tone: g.tone,
          entries: g.entries,
        }))
      : rangement === "reel"
        ? grouperParPartie(visibles)
      : rangement === "mode"
        ? grouperParMode(visibles, (e) => presentielAssignments.get(e.figurant_id) ?? null)
        : null;
  const ordreAffiche = groupes ? groupes.flatMap((g) => g.entries) : visibles;
  // Les flèches de la fenêtre « 🎬 Vidéos / photos » suivent l'ordre des cartes affichées.
  const personnesMedias = ordreAffiche.map((e) => ({ entryId: e.id, nom: nomComplet(e.figurants) || "—" }));
  const rangMedias = medias ? personnesMedias.findIndex((p) => p.entryId === medias.entryId) : -1;

  // Aperçu popup (bookings + échanges) — un item par profil affiché.
  const previewItems: PreviewItem[] = ordreAffiche.map((e) => ({
    id: e.figurant_id,
    prenom: e.figurants?.prenom ?? "",
    nom: e.figurants?.nom ?? "",
    ville: null,
    portraitUrl: vignetteByEntry.get(e.id) ?? null,
  }));

  function toggleSelect(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  // Coche (ou décoche) d'un coup tous les profils d'un groupe de statut, sans toucher au reste de la sélection.
  function toggleGroupe(ids: string[]) {
    lancerVagueCoches();
    setSelected((prev) => {
      const next = new Set(prev);
      const toutSelectionne = ids.every((id) => next.has(id));
      for (const id of ids) {
        if (toutSelectionne) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  }

  const nbEnvoyeesDe = (liste: CastingEntry[]) => liste.filter(selftapeEnvoyee).length;

  // Ancre « profil-<rôle>-<profil> » : la recherche du Casting et les notifications d'envoi y mènent directement.
  const carte = (entry: CastingEntry) => (
    <div key={entry.id} id={`profil-${role.id}-${entry.figurant_id}`} className="scroll-mt-24 rounded-2xl">
    <CastingEntryManageCard
      entry={entry}
      portraitUrl={vignetteByEntry.get(entry.id) ?? null}
      photosVignette={photosVignetteByEntry.get(entry.id) ?? []}
      photosPartenaire={photosPartenaireByEntry?.get(entry.id) ?? []}
      videoUrls={videoUrlsByEntry.get(entry.id) ?? []}
      photos={ordonnerPhotos(entryPhotosByEntry.get(entry.id) ?? [], entry.ordre_photos)}
      selected={selected.has(entry.id)}
      onToggleSelect={() => toggleSelect(entry.id)}
      previewItems={previewItems}
      previewIndex={ordreAffiche.indexOf(entry)}
      roleNom={role.nom}
      showAgent={role.categorie_cachet === "role"}
      ficheMensu={role.categorie_cachet !== "role"}
      dateLimiteEnvoi={role.date_limite_envoi}
      avisReel={avisReelByEntry[entry.id] ?? []}
      commentairesReel={commentairesReelByEntry[entry.id] ?? 0}
      origine={origineByEntry?.[entry.id] ?? null}
      indispo={indisposByEntry?.[entry.id] ?? null}
      suivi={suiviByEntry?.[entry.id] ?? null}
      pasRegardee={aRegarder.includes(entry.id) && ouvertes.get(entry.id) !== entry.submitted_at}
      homonymes={homonymesByEntry?.[entry.id] ?? null}
      presentiel={{ place: presentielAssignments.get(entry.figurant_id) ?? null, journees: presentielJournees }}
      onOuvrirMedias={() => setMedias({ entryId: entry.id, nom: nomComplet(entry.figurants) || "—" })}
    />
    </div>
  );

  const allSelected = entries.length > 0 && selected.size === entries.length;
  // Profils au statut « Validé » : les seuls qu'on peut envoyer en booking.
  const valides = entries.filter((e) => e.statut === "valide");

  function toggleSelectAll() {
    lancerVagueCoches();
    setSelected(allSelected ? new Set() : new Set(entries.map((e) => e.id)));
  }


  function changeRoleVisible(visible: boolean) {
    if (visible === role.visible_partage) return;
    startTransition(async () => {
      await updateCastingRoleVisiblePartage(role.id, visible);
    });
  }

  function changeAllEntriesVisible(visible: boolean) {
    startTransition(async () => {
      await updateAllCastingEntriesVisiblePartage(role.id, visible);
    });
  }

  function changePosition(value: string) {
    const n = Number(value);
    if (!Number.isFinite(n) || n === position) return;
    startTransition(async () => {
      await setCastingRolePosition(role.id, n);
    });
  }

  const calibrationSummary = [
    role.nb_videos > 0 ? `${role.nb_videos} vidéo${role.nb_videos > 1 ? "s" : ""}` : null,
    role.photo_labels.length > 0 ? `${role.photo_labels.length} photo${role.photo_labels.length > 1 ? "s" : ""}` : null,
    role.demande_bande_demo ? "bande démo" : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const deadlinePassed = !!role.date_limite_envoi && role.date_limite_envoi < new Date().toISOString().slice(0, 10);

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <input
              key={position}
              type="number"
              min={1}
              disabled={pending}
              defaultValue={position}
              onBlur={(e) => changePosition(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
              }}
              title="N° d'ordre — change ce chiffre pour déplacer le rôle"
              className="w-12 rounded-lg border border-border bg-ink px-1.5 py-1 text-center text-sm font-semibold outline-none focus:border-coral disabled:opacity-50"
            />
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              className="flex items-center gap-1.5 text-left"
              title={collapsed ? "Déplier le rôle" : "Réduire le rôle"}
            >
              <span className={cn("text-text-muted transition-transform", collapsed && "-rotate-90")}>▾</span>
              <h2 className="text-lg font-semibold">{role.nom}</h2>
            </button>
          </div>
          <p className="text-xs text-text-muted">
            {formatTournageLabel(role.date_tournage, role.date_tournage_fin) ?? "Date de tournage non définie"}
            {role.date_limite_envoi ? ` · Envoi avant le ${formatDateLong(role.date_limite_envoi)}` : ""}
            {calibrationSummary ? ` · ${calibrationSummary}` : ""}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <Badge>{CATEGORIE_CACHET_LABELS[role.categorie_cachet]}</Badge>
            <div className="flex gap-1">
              <button
                type="button"
                disabled={pending}
                onClick={() => changeRoleVisible(true)}
                title="Rôle visible sur le lien de partage réal"
                className={cn(
                  "rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors disabled:opacity-60",
                  role.visible_partage
                    ? "border-turquoise bg-turquoise/15 text-turquoise"
                    : "border-border-strong text-text hover:text-text"
                )}
              >
                👁️ Visible
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => changeRoleVisible(false)}
                title="Rôle masqué du lien de partage réal"
                className={cn(
                  "rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors disabled:opacity-60",
                  !role.visible_partage
                    ? "border-danger bg-danger/15 text-danger"
                    : "border-border-strong text-text hover:text-text"
                )}
              >
                🙈 Invisible
              </button>
            </div>
            <Badge tone={role.mode === "presentiel" ? "coral" : "default"}>
              {role.mode === "presentiel" ? "📅 " : "🎥 "}
              {CASTING_MODE_LABELS[role.mode]}
            </Badge>
            <Badge tone="turquoise">{submitted} envoyé{submitted > 1 ? "s" : ""}</Badge>
            <Badge tone="yellow">{entries.length - submitted} en attente</Badge>
            {deadlinePassed && <Badge tone="danger">Envoi clos</Badge>}
          </div>
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="ghost" onClick={() => setCalibrateOpen(true)}>
            ⚙️ Calibrer
          </Button>
          {/* Calibrage dans une fenêtre : la carte du rôle et ses profils restent en place derrière. */}
          {calibrateOpen && (
            <Modale titre={`⚙️ Calibrer « ${role.nom} »`} sousTitre="Ce que contient le rôle et ce qu'on demande aux candidat·es" onClose={() => setCalibrateOpen(false)} large>
              <CastingRoleForm projetId={projetId} role={role} />
            </Modale>
          )}
          {/* Jamais d'un seul clic : fenêtre de confirmation, et le nom du rôle à écrire s'il contient des profils. */}
          <SupprimerRole roleId={role.id} nom={role.nom} profils={entries.length} selftapes={nbEnvoyees} disabled={pending} />
        </div>
      </div>

      {!collapsed && (
        <>

      <div className="flex flex-wrap items-start gap-2">
        <QuickAddFigurantCasting
          roleId={role.id}
          roleNom={role.nom}
          alreadyAddedIds={entries.map((e) => e.figurant_id)}
        />
        <AjoutDepuisAnnonce roleId={role.id} roleNom={role.nom} />
        <AjoutRapideCasting roleId={role.id} />
      </div>

      {entries.length > 0 && (
        // Téléphone : la rangée passe à la ligne (« Sélectionner les validés » sortait de l'écran à 320 px).
        <div className="flex items-center gap-1.5 max-sm:flex-wrap">
          <button
            type="button"
            onClick={toggleSelectAll}
            className="rounded-full border border-coral/60 bg-coral/10 px-2 py-0.5 text-[11px] font-medium text-coral transition-colors hover:bg-coral/20"
          >
            {allSelected ? "Tout désélectionner" : `Tout sélectionner (${entries.length})`}
          </button>
          <button
            type="button"
            onClick={() => {
              setSelected(new Set(entries.map((e) => e.id)));
              actions.current?.ouvrirMessage("selftape");
            }}
            className="rounded-full border border-coral/60 bg-coral/10 px-2 py-0.5 text-[11px] font-medium text-coral transition-colors hover:bg-coral/20"
          >
            📹 Demander une selftape à tous ({entries.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setSelected(new Set(entries.map((e) => e.id)));
              actions.current?.ouvrirMessage("libre");
            }}
            className="rounded-full border border-coral/60 bg-coral/10 px-2 py-0.5 text-[11px] font-medium text-coral transition-colors hover:bg-coral/20"
          >
            💬 Écrire à tous ({entries.length})
          </button>
          {valides.length > 0 && (
            <button
              type="button"
              onClick={() => setSelected(new Set(valides.map((e) => e.id)))}
              className="rounded-full border border-coral/60 bg-coral/10 px-2 py-0.5 text-[11px] font-medium text-coral transition-colors hover:bg-coral/20"
            >
              Sélectionner les validés ({valides.length})
            </button>
          )}
          {/* Comparer côte à côte (30/12/2026) : proposé dès que 2 à 4 profils du rôle sont cochés. */}
          {peutComparer(selected.size) && (
            <button
              type="button"
              onClick={() => setComparer(true)}
              className="rounded-full border-2 border-text bg-ink px-3 py-0.5 text-xs font-bold text-text transition-colors hover:bg-ink-raised"
            >
              ⚖️ Comparer ({selected.size})
            </button>
          )}
          {selected.size > COMPARER_MAX && <span className="text-[11px] text-text-muted">⚖️ Comparer : coche de 2 à 4 profils.</span>}
        </div>
      )}

      {entries.length > 0 && (
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-text-muted">Profils du rôle sur le lien réal :</span>
          <button
            type="button"
            disabled={pending}
            onClick={() => changeAllEntriesVisible(true)}
            className="rounded-full border border-turquoise/60 bg-turquoise/10 px-2 py-0.5 text-[11px] font-medium text-turquoise transition-colors hover:bg-turquoise/20 disabled:opacity-60"
          >
            👁️ Tous visibles
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => changeAllEntriesVisible(false)}
            className="rounded-full border border-border-strong px-2 py-0.5 text-[11px] font-medium text-text transition-colors hover:text-text disabled:opacity-60"
          >
            🙈 Tous invisibles
          </button>
        </div>
      )}

      {entries.length > 1 && (
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-text-muted">Ranger par :</span>
            {([["reel", "Lien réal / selftape"], ["statut", "Statut"], ["mode", "Selftape / Présentiel"], ["nom", "Ordre alphabétique"]] as const).map(([valeur, libelle]) => (
              <button
                key={valeur}
                type="button"
                onClick={() => choisirRangement(valeur)}
                aria-pressed={rangement === valeur}
                className={cn(
                  "rounded-full border-2 px-3 py-0.5 text-xs font-semibold transition-colors",
                  rangement === valeur ? "border-coral bg-coral text-ink" : "border-border-strong text-text hover:border-coral"
                )}
              >
                {libelle}
              </button>
            ))}
          </div>
          {entries.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-text-muted">Voir :</span>
              <SelectMenu
                value={filtreActif ?? ""}
                onChange={(e) => setStatutFiltre((e.target.value || null) as BookingStatut | null)}
                aria-label="Voir un statut"
                className={cn(
                  "rounded-full border-2 bg-ink px-3 py-0.5 text-xs font-semibold outline-none transition-colors focus:border-coral",
                  filtreActif ? "border-coral" : "border-border-strong"
                )}
              >
                <option value="">Tous les statuts ({entriesVues.length})</option>
                {groupesTous.map((g) => (
                  <option key={g.statut} value={g.statut}>
                    {g.label} ({g.entries.length})
                  </option>
                ))}
              </SelectMenu>
              {nbEnvoyees > 0 && (
                <button
                  type="button"
                  onClick={() => setSeulementEnvoyees((v) => !v)}
                  aria-pressed={filtreEnvoyees}
                  title="Ne garder que les profils qui ont envoyé leur selftape"
                  className={cn(
                    "rounded-full border-2 px-3 py-0.5 text-xs font-semibold transition-colors",
                    filtreEnvoyees ? "border-coral bg-coral text-ink" : "border-border-strong text-text hover:border-coral"
                  )}
                >
                  🎥 Selftapes envoyées ({nbEnvoyees})
                </button>
              )}
              {AVIS_ORDRE.some((a) => nbAvis[a] > 0) && (
                <span className="flex flex-wrap items-center gap-1.5" aria-label="Filtrer sur l'avis du réal">
                  <span className="text-xs font-bold text-text">🎬 Avis du réal :</span>
                  {AVIS_ORDRE.filter((a) => nbAvis[a] > 0).map((a) => (
                    <button
                      key={a}
                      type="button"
                      onClick={() => setAvisFiltre((v) => (v === a ? null : a))}
                      aria-pressed={filtreAvis === a}
                      title={`Ne garder que les profils notés « ${AVIS_LIBELLES[a]} » par le·la réal`}
                      className={cn(
                        "rounded-full border-2 px-3 py-0.5 text-xs font-semibold transition-colors",
                        // Actif : même style que les autres filtres actifs (couleur pleine), suivi de « × ».
                        filtreAvis === a ? "border-coral bg-coral text-ink" : cn(AVIS_STYLE[a], "text-text hover:border-text")
                      )}
                    >
                      {AVIS_SYMBOLES[a]} {AVIS_LIBELLES[a]} ({nbAvis[a]})
                      {/* Filtre en cours : « × » pour le retirer (repère sans la couleur). */}
                      {filtreAvis === a ? " ×" : ""}
                    </button>
                  ))}
                </span>
              )}
              {filtreActif && (
                <button
                  type="button"
                  onClick={() => setStatutFiltre(null)}
                  className="rounded-full border-2 border-border-strong px-3 py-0.5 text-xs font-semibold text-text hover:border-coral"
                >
                  Tout afficher
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {groupes ? (
        groupes.map((g) => {
          const ids = g.entries.map((e) => e.id);
          const toutSelectionne = ids.every((id) => selected.has(id));
          if (ids.length === 0) {
            // Statut vide : une seule ligne, pour ne pas allonger la page de 13 blocs.
            return (
              <section key={g.cle} aria-label={g.label} className="flex items-center gap-2 border-b border-border pb-1">
                <span aria-hidden className={cn("h-2 w-2 rounded-full", PASTILLE_TON[g.tone] ?? PASTILLE_TON.default)} />
                <h4 className="text-xs font-semibold text-text-muted">{g.label}</h4>
                <span className="text-xs text-text-muted">0 · personne pour l&apos;instant</span>
              </section>
            );
          }
          return (
            <section key={g.cle} aria-label={g.label} className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2 border-b border-border pb-1">
                <span aria-hidden className={cn("h-2.5 w-2.5 rounded-full", PASTILLE_TON[g.tone] ?? PASTILLE_TON.default)} />
                <h4 className="text-sm font-semibold">{g.label}</h4>
                <span className="text-xs text-text-muted">{g.entries.length}</span>
                {nbEnvoyeesDe(g.entries) > 0 && (
                  <span className="text-xs font-medium text-text">
                    · 🎥 {nbEnvoyeesDe(g.entries)} selftape{nbEnvoyeesDe(g.entries) > 1 ? "s" : ""} envoyée{nbEnvoyeesDe(g.entries) > 1 ? "s" : ""}, en tête
                  </span>
                )}
                {ids.length > 0 && (
                  <button
                    type="button"
                    onClick={() => toggleGroupe(ids)}
                    className="ml-auto rounded-full border border-border-strong px-2 py-0.5 text-[11px] font-medium text-text transition-colors hover:border-coral"
                  >
                    {toutSelectionne ? "Désélectionner le groupe" : `Sélectionner le groupe (${g.entries.length})`}
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-[repeat(auto-fill,minmax(28rem,1fr))]">{g.entries.map(carte)}</div>
            </section>
          );
        })
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[repeat(auto-fill,minmax(28rem,1fr))]">{visibles.map(carte)}</div>
      )}
      {entries.length === 0 && <p className="text-sm text-text-muted">Aucun profil dans ce rôle pour l&apos;instant.</p>}

      <ActionsSelectionRole
        projetId={projetId}
        projetNom={projetNom}
        origin={origin}
        signature={signature}
        role={role}
        entries={entries}
        selected={selected}
        setSelected={setSelected}
        templates={templates}
        presentielJournees={presentielJournees}
        presentielAssignments={presentielAssignments}
        poignee={actions}
      />
      {comparer && peutComparer(selected.size) && (
        <ComparerProfils
          roleNom={role.nom}
          onRegarder={regarder}
          onClose={() => setComparer(false)}
          profils={entries
            .filter((e) => selected.has(e.id))
            .map((e): ProfilCompare => {
              const age = computeAge(e.figurants?.date_naissance ?? null);
              const taille = e.figurants?.taille_cm;
              const vignette = vignetteByEntry.get(e.id);
              const photos = photosVignetteByEntry.get(e.id) ?? [];
              // La vignette choisie pour le rôle d'abord, puis les autres photos.
              const ordonnees = vignette ? [...photos.filter((ph) => ph.url === vignette), ...photos.filter((ph) => ph.url !== vignette)] : photos;
              return {
                id: e.id,
                nom: nomComplet(e.figurants) || "—",
                infos: [
                  age !== null ? `${age} ans` : null,
                  taille ? `${(taille / 100).toFixed(2).replace(".", ",")} m` : null,
                  e.figurants?.ville ?? null,
                ].filter((x): x is string => !!x),
                statut: castingStatutLabel(e.statut),
                avis: (avisReelByEntry[e.id] ?? []).map((a) => `${AVIS_LIBELLES[a.avis]} — ${a.nom}${a.role ? ` (${a.role})` : ""}`),
                alerte: indisposByEntry?.[e.id] ?? null,
                photos: ordonnees.length > 0 ? ordonnees : vignette ? [{ id: "vignette", url: vignette, label: "Photo" }] : [],
                videos: (videoUrlsByEntry.get(e.id) ?? []).map((v) => ({ url: v.url, label: v.label })),
              };
            })}
        />
      )}
      {medias && (
        <FicheProfil
          variante="medias"
          entryId={medias.entryId}
          nom={medias.nom}
          onClose={() => setMedias(null)}
          position={rangMedias >= 0 ? { rang: rangMedias + 1, total: personnesMedias.length } : null}
          precedent={rangMedias > 0 ? personnesMedias[rangMedias - 1] : null}
          suivant={rangMedias >= 0 && rangMedias < personnesMedias.length - 1 ? personnesMedias[rangMedias + 1] : null}
          aller={setMedias}
        />
      )}
        </>
      )}
    </Card>
  );
}
