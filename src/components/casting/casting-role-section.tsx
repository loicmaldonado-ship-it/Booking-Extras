"use client";

import { AjouterContactsMac } from "@/components/contacts/ajouter-contacts-mac";
import { SelectMenu } from "@/components/ui/menu-choix";
import { nomComplet, formatPrenom } from "@/lib/noms";
import type { GalleryPhoto } from "@/components/ui/zoomable-image";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Card, Badge } from "@/components/ui/card";
import { EnvoyerTextos } from "@/components/textos/envoyer-textos";
import { enregistrerDernierMessage, lireDernierMessage } from "@/lib/messages/derniers-actions";
import { Modale } from "@/components/ui/modale";
import { LibelleEnvoi } from "@/components/ui/libelle-envoi";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Select } from "@/components/ui/field";
import { substituteTokens, substituteTokensHtml } from "@/lib/bookings/convocation";
import {
  deleteCastingRole,
  setCastingRolePosition,
  recordCastingMessage,
  recordCastingMessagesBulk,
  rouvrirEnvoiCasting,
  updateAllCastingEntriesVisiblePartage,
  updateCastingEntriesStatutBulk,
  updateCastingRoleVisiblePartage,
} from "@/lib/casting/actions";
import { cn } from "@/lib/cn";
import { decisionReouverture } from "@/lib/casting/rouvrir-envoi";
import { noterConvocationPresentiel, placerPlusieursEnPresentiel } from "@/lib/casting-presentiel/actions";
import { jourCourt } from "@/lib/casting-presentiel/jour-court";
import { adresseVoletPresentiel } from "@/lib/casting-presentiel/volet";
import { defaultCastingInviteMessage, defaultCastingRelanceMessage, MARQUE_A_REMPLIR } from "@/lib/casting/message-template";
import { defaultPresentielConvocationMessage } from "@/lib/casting-presentiel/message-template";
import { formatDateLong } from "@/lib/format-date";
import { CastingEntryManageCard } from "@/components/casting/casting-entry-manage-card";
import type { AvisReel } from "@/lib/casting/avis";
import type { PreviewItem } from "@/components/figurants/figurant-preview-modal";
import { CastingRoleForm } from "@/components/casting/casting-role-form";
import { QuickAddFigurantCasting } from "@/components/casting/quick-add-figurant-casting";
import { AjoutRapideCasting } from "@/components/casting/ajout-rapide-casting";
import { AjoutDepuisAnnonce } from "@/components/casting/ajout-depuis-annonce";
import { EnvoyerEnBooking } from "@/components/casting/envoyer-en-booking";
import { AutresRolesSelection } from "@/components/casting/autres-roles-selection";
import {
  CATEGORIE_CACHET_LABELS,
  CASTING_MODE_LABELS,
  CASTING_STATUTS,
  formatTournageLabel,
  formatTournageClause,
  type CastingRole,
  type CastingEntry,
} from "@/lib/casting/types";
import type { BookingStatut } from "@/lib/bookings/types";
import type { CastingEntryPhoto } from "@/lib/casting/data";
import type { PhotoVignette } from "@/lib/casting/vignette";
import { nomModele, type MessageTemplate } from "@/lib/templates/types";
import { BoutonApercuPdf } from "@/components/casting/apercu-pdf";
import { genererVcardsCasting } from "@/lib/casting/vcards-actions";
import { grouperParMode, grouperParStatut, selftapeEnvoyee, type Rangement } from "@/lib/casting/rangement";
import type { PresentielJourneeAvecCreneaux, PresentielAssignment } from "@/lib/casting-presentiel/journees";
import type { Homonymes } from "@/lib/casting/homonymes";

const DEFAULT_BODY = "Bonjour {prenom},\n\n";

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
};

// Fenêtre de message : selftape (lien de dépôt), message libre, ou convocation présentiel (10/12/2026). Chaque type
// garde SON dernier message envoyé.
type ModeMessage = "selftape" | "libre" | "convocation";
const MEMOIRE_MODE: Record<ModeMessage, string> = { selftape: "casting-selftape", libre: "casting-libre", convocation: "casting-convocation" };

function jourCourtIso(iso: string) {
  return new Date(iso).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" });
}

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
  // Position 1-indexée dans l'ordre d'affichage actuel du projet — pas
  // juste role.ordre brut (qui peut être décalé/non contigu) : ce que le
  // champ numéro doit montrer et permettre de changer directement.
  position: number;
  // Ouvert dès l'affichage (depuis la liste compacte des rôles).
  defaultOpen?: boolean;
}) {
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(!defaultOpen);
  const [calibrateOpen, setCalibrateOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  // Profils dont l'envoi est en cours (« Envoi… » sur leur bouton) ; « tous » pour le bouton Envoyer à tous.
  const [envoiIds, setEnvoiIds] = useState<Set<string>>(new Set());
  const [envoiTous, setEnvoiTous] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [messageOuvert, setMessageOuvert] = useState(false);
  const [bulkSubject, setBulkSubject] = useState(`Booking Extras — casting « ${role.nom} »`);
  const [bulkMessage, setBulkMessage] = useState(() => defaultCastingInviteMessage(role));
  const [sentBulk, setSentBulk] = useState<Set<string>>(new Set());
  // Deux messages distincts : « selftape » (avec le lien de dépôt, redemandable à volonté) et « libre » (proposition,
  // refus, infos…). Un envoi n'est marqué « Envoyé » que pour le texte exact envoyé : modifier le message réactive les envois.
  const [modeMessage, setModeMessage] = useState<ModeMessage>("selftape");
  const [sentAvec, setSentAvec] = useState("");
  const [sendError, setSendError] = useState<string | null>(null);
  const [reouvertureMessage, setReouvertureMessage] = useState<string | null>(null);
  const [presentielJourneeId, setPresentielJourneeId] = useState("");
  const [presentielResult, setPresentielResult] = useState<string | null>(null);
  const [presentielError, setPresentielError] = useState<string | null>(null);
  const [bulkStatut, setBulkStatut] = useState<BookingStatut | "">("");
  const [bulkStatutError, setBulkStatutError] = useState<string | null>(null);
  // Fenêtre d'action ouverte depuis la barre flottante (le message a la sienne : messageOuvert).
  const [fenetre, setFenetre] = useState<"statut" | "roles" | "booking" | "presentiel" | null>(null);
  // Rangement des profils : par statut (défaut, du plus urgent au plus avancé) ou par ordre alphabétique, avec un filtre
  // sur un statut. Le choix de rangement est mémorisé sur cet ordinateur (confort d'affichage, jamais indispensable).
  const [rangement, setRangement] = useState<Rangement>("statut");
  const [seulementEnvoyees, setSeulementEnvoyees] = useState(false);
  const [statutFiltre, setStatutFiltre] = useState<BookingStatut | null>(null);
  useEffect(() => {
    try {
      const memo = window.localStorage.getItem("casting-rangement");
      // Lecture du stockage après le premier rendu (sinon le serveur et le navigateur afficheraient deux ordres différents).
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (memo === "statut" || memo === "nom" || memo === "mode") setRangement(memo);
    } catch {
      /* stockage indisponible : on garde le rangement par défaut */
    }
  }, []);
  function choisirRangement(r: Rangement) {
    setRangement(r);
    try {
      window.localStorage.setItem("casting-rangement", r);
    } catch {
      /* ignoré */
    }
  }

  // « 📇 vCards » : cartes de contact des profils sélectionnés, téléchargées en un fichier .vcf.
  const [vcardsPending, startVcardsTransition] = useTransition();
  const [vcardsMessage, setVcardsMessage] = useState<{ texte: string; erreur: boolean } | null>(null);

  function telechargerVcards() {
    setVcardsMessage(null);
    const ids = entries.filter((e) => selected.has(e.id)).map((e) => e.id);
    startVcardsTransition(async () => {
      const res = await genererVcardsCasting(ids);
      if (res.error || !res.contenu || !res.nom) {
        setVcardsMessage({ texte: res.error ?? "Export impossible, réessaie.", erreur: true });
        return;
      }
      const lien = document.createElement("a");
      const url = URL.createObjectURL(new Blob([res.contenu], { type: "text/vcard;charset=utf-8" }));
      lien.href = url;
      lien.download = res.nom;
      document.body.appendChild(lien);
      lien.click();
      lien.remove();
      URL.revokeObjectURL(url);
      const n = res.nbCartes ?? 0;
      const sans = res.nbSansContact ?? 0;
      setVcardsMessage({
        texte: `${n} vCard${n > 1 ? "s" : ""} téléchargée${n > 1 ? "s" : ""}${sans > 0 ? ` · ${sans} sans téléphone ni email, ignoré${sans > 1 ? "s" : ""}` : ""}`,
        erreur: false,
      });
    });
  }

  const submitted = entries.filter((e) => e.submitted_at).length;

  // Profils affichés : filtrés sur un statut si demandé, puis rangés par statut ou par nom. L'aperçu (flèches
  // précédent / suivant) suit exactement l'ordre affiché.
  // Les 14 statuts sont toujours proposés (même sans profil) : on peut ranger ou filtrer sur n'importe lequel.
  // « 🎥 Selftapes envoyées » : ne garder que celles et ceux qui ont envoyé (13/12/2026). S'il n'y en a plus, le
  // filtre retombe tout seul.
  const nbEnvoyees = entries.filter(selftapeEnvoyee).length;
  const filtreEnvoyees = seulementEnvoyees && nbEnvoyees > 0;
  const entriesVues = filtreEnvoyees ? entries.filter(selftapeEnvoyee) : entries;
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
      : rangement === "mode"
        ? grouperParMode(visibles, (e) => presentielAssignments.get(e.figurant_id) ?? null)
        : null;
  const ordreAffiche = groupes ? groupes.flatMap((g) => g.entries) : visibles;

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
      photoLabels={role.photo_labels}
      photos={entryPhotosByEntry.get(entry.id) ?? []}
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
      homonymes={homonymesByEntry?.[entry.id] ?? null}
      presentiel={{ place: presentielAssignments.get(entry.figurant_id) ?? null, journees: presentielJournees }}
    />
    </div>
  );

  // Profils sélectionnés dont le lien d'envoi répondrait « Déjà envoyé » (selftape déjà transmise, ou dépôt fermé).
  const dejaEnvoyes = entries.filter((e) => selected.has(e.id) && decisionReouverture(e).action !== "rien");
  const aRouvrir = dejaEnvoyes.filter((e) => decisionReouverture(e).action === "rouvrir");
  const nonRouvrables = dejaEnvoyes.filter((e) => decisionReouverture(e).action === "refuser");
  // Le message contient le lien de dépôt : les profils à rouvrir doivent l'être avant l'envoi (sinon « Déjà envoyé »).
  const lienDansMessage = modeMessage === "selftape" || bulkMessage.includes("{lien}");
  const envoiBloque = lienDansMessage && aRouvrir.length > 0;
  const texteEnvoi = `${bulkSubject}\n${bulkMessage}`;
  const estEnvoye = (id: string) => sentBulk.has(id) && sentAvec === texteEnvoi;
  const dejaConvoque = (e: CastingEntry) => modeMessage === "convocation" && !!presentielAssignments.get(e.figurant_id)?.convocationEnvoyeeLe;
  // Profils sélectionnés qui ont un jour de présentiel : le bouton « 📨 Convocation » n'apparaît que s'il y en a.
  const nbPlacesSelection = entries.filter((e) => selected.has(e.id) && presentielAssignments.has(e.figurant_id)).length;
  const aCompleter = bulkMessage.includes(MARQUE_A_REMPLIR) || bulkSubject.includes(MARQUE_A_REMPLIR);
  const memoireMessage = `${MEMOIRE_MODE[modeMessage]}:${role.id}`;
  const allSelected = entries.length > 0 && selected.size === entries.length;
  // Profils au statut « Validé » : les seuls qu'on peut envoyer en booking.
  const valides = entries.filter((e) => e.statut === "valide");
  const idsValidesSelectionnes = valides.filter((e) => selected.has(e.id)).map((e) => e.id);

  function toggleSelectAll() {
    setSelected(allSelected ? new Set() : new Set(entries.map((e) => e.id)));
  }

  function tokens(entry: CastingEntry) {
    const assignment = presentielAssignments.get(entry.figurant_id);
    return {
      prenom: formatPrenom(entry.figurants?.prenom),
      projet: projetNom,
      role: role.nom,
      date: formatTournageClause(role.date_tournage, role.date_tournage_fin),
      deadline: role.date_limite_envoi ? formatDateLong(role.date_limite_envoi) : "",
      signature,
      lien: `${origin}/casting/upload/${entry.request_token}`,
      lieu: assignment?.lieu ?? "Lieu à confirmer",
      horaire: assignment ? `${assignment.dateLabel}${assignment.heureLabel ? ` de ${assignment.heureLabel}` : " — créneau à définir"}` : "Créneau à définir",
    };
  }

  function applyTemplate(t?: MessageTemplate) {
    setBulkSubject(t ? t.sujet : `Casting « ${role.nom} »`);
    setBulkMessage(t ? t.corps : DEFAULT_BODY);
  }

  function applyInviteTemplate() {
    setBulkSubject(`Booking Extras — casting « ${role.nom} »`);
    setBulkMessage(defaultCastingInviteMessage(role));
  }

  function applyRelanceTemplate() {
    setBulkSubject(`Booking Extras — nouvelles indications pour « ${role.nom} »`);
    setBulkMessage(defaultCastingRelanceMessage(role));
  }

  function applyConvocationTemplate() {
    setBulkSubject(`Convocation casting — ${projetNom}`);
    setBulkMessage(defaultPresentielConvocationMessage());
  }

  function rouvrirEnvois() {
    const ids = aRouvrir.map((e) => e.id);
    if (ids.length === 0) return;
    setReouvertureMessage(null);
    startTransition(async () => {
      let res: Awaited<ReturnType<typeof rouvrirEnvoiCasting>>;
      try {
        res = await rouvrirEnvoiCasting(ids);
      } catch {
        setReouvertureMessage("La connexion a été coupée : recharge la page pour voir qui a été rouvert.");
        return;
      }
      if (res.error) {
        setReouvertureMessage(res.error);
        return;
      }
      const nomDe = (id: string) => nomComplet(entries.find((e) => e.id === id)?.figurants);
      const refus = (res.refuses ?? []).map((r) => `${nomDe(r.id)} (${r.raison})`);
      setReouvertureMessage(
        `${res.rouverts ?? 0} envoi${(res.rouverts ?? 0) > 1 ? "s" : ""} rouvert${(res.rouverts ?? 0) > 1 ? "s" : ""} : le lien déjà envoyé refonctionne.` +
          (refus.length > 0 ? ` Non rouvert${refus.length > 1 ? "s" : ""} : ${refus.join(" ; ")}.` : "")
      );
      router.refresh();
    });
  }

  // On peut écrire à la personne : une adresse (la sienne ou celle de son agent) et une fiche de notre équipe.
  // Une convocation ne part qu'aux profils qui ont un jour de présentiel.
  function joignable(entry: CastingEntry) {
    return !entry.hors_equipe && !!(entry.figurants?.email || entry.figurants?.agent_email) && (modeMessage !== "convocation" || presentielAssignments.has(entry.figurant_id));
  }

  // Convocations parties : notées sur la place de chaque profil (« 📨 Convoqué·e le … »). Un message qui donne
  // l'horaire ({horaire}) est une convocation, par mail comme par texto, quel que soit le modèle choisi.
  const estConvocation = modeMessage === "convocation" || bulkMessage.includes("{horaire}") || bulkSubject.includes("{horaire}");
  async function noterConvocations(ids: string[]) {
    if (!estConvocation) return;
    const entryIds = ids.flatMap((id) => {
      const e = entries.find((x) => x.id === id);
      const place = e ? presentielAssignments.get(e.figurant_id) : null;
      return place ? [place.entryId] : [];
    });
    const res = await Promise.all(entryIds.map((id) => noterConvocationPresentiel(id)));
    const erreur = res.find((r) => r.error)?.error;
    if (erreur) setSendError(erreur);
    router.refresh();
  }

  function sendTo(entry: CastingEntry) {
    if (!joignable(entry) || !bulkMessage.trim()) return;
    const tk = tokens(entry);
    const texte = bulkMessage;
    const body = substituteTokens(texte, tk);
    const subj = substituteTokens(bulkSubject, tk);
    const html = substituteTokensHtml(texte, tk, { bold: ["role", "projet"], italic: ["signature"] });
    setSendError(null);
    setEnvoiIds((prev) => new Set(prev).add(entry.id));
    startTransition(async () => {
      const result = await recordCastingMessage(entry.figurant_id, body, entry.figurants!.email, subj, projetId, {
        agentEmail: entry.figurants?.agent_email,
        rolePdfPath: role.pdf_storage_path,
        rolePdfFilename: role.pdf_filename,
        html,
      }).finally(() =>
        setEnvoiIds((prev) => {
          const next = new Set(prev);
          next.delete(entry.id);
          return next;
        })
      );
      // « Envoyé » seulement quand le serveur confirme : un échec laisse le bouton disponible pour réessayer.
      if (result?.error) setSendError(`Échec de l'envoi à ${nomComplet(entry.figurants)} : ${result.error}`);
      else {
        setSentBulk((prev) => new Set([...(sentAvec === texteEnvoi ? prev : []), entry.id]));
        setSentAvec(texteEnvoi);
        enregistrerDernierMessage(memoireMessage, bulkSubject, bulkMessage);
        await noterConvocations([entry.id]);
      }
    });
  }

  // Ouvre la fenêtre : « selftape » (lien de dépôt) ou « libre » (messages communs). Chaque type reprend SON dernier message
  // (sur tous les appareils) ; sans historique, la selftape part de l'invitation et le libre d'un message vierge.
  function ouvrirMessage(mode: ModeMessage = "libre") {
    setModeMessage(mode);
    setSentBulk(new Set());
    setSentAvec("");
    setReouvertureMessage(null);
    setSendError(null);
    if (mode === "selftape") applyInviteTemplate();
    else if (mode === "convocation") applyConvocationTemplate();
    else applyTemplate();
    setMessageOuvert(true);
    lireDernierMessage(`${MEMOIRE_MODE[mode]}:${role.id}`).then((dernier) => {
      if (!dernier) return;
      if (dernier.sujet) setBulkSubject(dernier.sujet);
      setBulkMessage(dernier.corps);
    });
  }

  function sendToAll() {
    // Une convocation ne repart pas d'elle-même à qui l'a déjà reçue (bouton « Renvoyer » sur sa ligne).
    const targets = entries.filter((e) => selected.has(e.id) && joignable(e) && !estEnvoye(e.id) && !dejaConvoque(e));
    if (targets.length === 0 || !bulkMessage.trim()) return;

    const payload = targets.map((entry) => {
      const tk = tokens(entry);
      const texte = bulkMessage;
      return {
        figurantId: entry.figurant_id,
        email: entry.figurants?.email ?? null,
        agentEmail: entry.figurants?.agent_email,
        subject: substituteTokens(bulkSubject, tk),
        corps: substituteTokens(texte, tk),
        html: substituteTokensHtml(texte, tk, { bold: ["role", "projet"], italic: ["signature"] }),
      };
    });
    setSendError(null);
    setEnvoiTous(true);
    setEnvoiIds(new Set(targets.map((e) => e.id)));
    startTransition(async () => {
      let results: Awaited<ReturnType<typeof recordCastingMessagesBulk>>["results"];
      try {
        ({ results } = await recordCastingMessagesBulk(payload, projetId, {
          rolePdfPath: role.pdf_storage_path,
          rolePdfFilename: role.pdf_filename,
        }));
      } catch {
        // Connexion coupée ou page mise à jour pendant l'envoi : on ne sait pas qui a reçu. Rien n'est marqué « Envoyé »
        // à la place du serveur ; il faut vérifier avant de relancer pour ne pas écrire deux fois aux mêmes personnes.
        setSendError("La connexion a été coupée pendant l'envoi : certain·es ont peut-être déjà reçu le message. Recharge la page et regarde les messages de chaque profil avant de renvoyer.");
        return;
      } finally {
        setEnvoiTous(false);
        setEnvoiIds(new Set());
      }
      // Un profil n'est marqué « Envoyé » que si le serveur a confirmé son envoi. Les échecs sont nommés avec leur
      // raison et restent disponibles pour un nouvel essai (« Envoyer » à tous ne renvoie qu'à ceux qui restent).
      const echecs = results.filter((r) => r.error);
      const reussis = new Set(results.filter((r) => !r.error).map((r) => r.figurantId));
      setSentBulk((prev) => new Set([...(sentAvec === texteEnvoi ? prev : []), ...targets.filter((e) => reussis.has(e.figurant_id)).map((e) => e.id)]));
      setSentAvec(texteEnvoi);
      if (echecs.length > 0) {
        const detail = echecs
          .map((r) => `${nomComplet(targets.find((e) => e.figurant_id === r.figurantId)?.figurants)} (${r.error})`)
          .join(" ; ");
        setSendError(`${reussis.size} envoyé${reussis.size > 1 ? "s" : ""}, ${echecs.length} en échec : ${detail}`);
      }
      if (reussis.size > 0) {
        enregistrerDernierMessage(memoireMessage, bulkSubject, bulkMessage);
        await noterConvocations(targets.filter((e) => reussis.has(e.figurant_id)).map((e) => e.id));
      }
    });
  }

  const selectedJournee = presentielJournees.find((j) => j.id === presentielJourneeId);

  function placerSelection(creneauId: string | null) {
    if (!presentielJourneeId) return;
    setPresentielError(null);
    setPresentielResult(null);
    const figurantIds = entries.filter((e) => selected.has(e.id)).map((e) => e.figurant_id);
    startTransition(async () => {
      const r = await placerPlusieursEnPresentiel({ projetId, roleId: role.id, figurantIds, journeeId: presentielJourneeId, creneauId });
      if (r.error) {
        setPresentielError(r.error);
        return;
      }
      const morceaux = [
        r.places ? `${r.places} placé${r.places > 1 ? "s" : ""} sur un créneau` : null,
        r.sansHeure ? `${r.sansHeure} sur la journée, heure à fixer` : null,
      ].filter(Boolean);
      setPresentielResult(`✓ ${morceaux.join(", ") || "Rien à changer"}.`);
      if (r.erreurs && r.erreurs.length > 0) setPresentielError(r.erreurs.join(" "));
      router.refresh();
    });
  }

  function applyBulkStatut() {
    if (!bulkStatut) return;
    setBulkStatutError(null);
    const entryIds = entries.filter((e) => selected.has(e.id)).map((e) => e.id);
    startTransition(async () => {
      const result = await updateCastingEntriesStatutBulk(entryIds, bulkStatut);
      if (result?.error) setBulkStatutError(result.error);
      else {
        setSelected(new Set());
        setFenetre(null);
      }
    });
  }

  function removeRole() {
    startTransition(async () => {
      const res = await deleteCastingRole(role.id);
      if (res?.error) alert(res.error);
    });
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
          <Button type="button" variant="ghost" disabled={pending} onClick={removeRole}>
            Supprimer le rôle
          </Button>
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
              ouvrirMessage("selftape");
            }}
            className="rounded-full border border-coral/60 bg-coral/10 px-2 py-0.5 text-[11px] font-medium text-coral transition-colors hover:bg-coral/20"
          >
            📹 Demander une selftape à tous ({entries.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setSelected(new Set(entries.map((e) => e.id)));
              ouvrirMessage("libre");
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
            {([["statut", "Statut"], ["mode", "Selftape / Présentiel"], ["nom", "Ordre alphabétique"]] as const).map(([valeur, libelle]) => (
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

      {selected.size > 0 && (
        <>
          {/* Barre d'actions flottante : toujours visible en bas de l'écran tant que des profils sont sélectionnés. */}
          <div className="barre-montee pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-3">
            <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-2 rounded-2xl border-2 border-border-strong bg-ink px-3 py-2 shadow-lg">
              <span className="px-1 text-sm font-semibold">
                {selected.size} sélectionné{selected.size > 1 ? "·es" : "·e"}
              </span>
              <Button type="button" onClick={() => ouvrirMessage("selftape")}>
                📹 Selftape (lien)
              </Button>
              <Button type="button" variant="secondary" onClick={() => ouvrirMessage("libre")}>
                💬 Message
              </Button>
              {nbPlacesSelection > 0 && (
                <Button type="button" variant="secondary" onClick={() => ouvrirMessage("convocation")}>
                  📨 Convocation
                </Button>
              )}
              <Button type="button" variant="secondary" onClick={() => setFenetre("statut")}>
                Statut
              </Button>
              <Button type="button" variant="secondary" onClick={() => setFenetre("roles")}>
                ↪ Déplacer / Ajouter
              </Button>
              <Button type="button" variant="secondary" disabled={vcardsPending} onClick={telechargerVcards}>
                {vcardsPending ? "Préparation…" : "📇 vCards"}
              </Button>
              <AjouterContactsMac demande={() => ({ type: "casting", entryIds: entries.filter((e) => selected.has(e.id)).map((e) => e.id) })} />
              {valides.length > 0 && (
                <Button type="button" variant="secondary" onClick={() => setFenetre("booking")}>
                  → Booking
                </Button>
              )}
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setPresentielResult(null);
                  setPresentielError(null);
                  setFenetre("presentiel");
                }}
              >
                📅 Placer en présentiel
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setSelected(new Set());
                  setFenetre(null);
                  setVcardsMessage(null);
                }}
              >
                Annuler
              </Button>
              {vcardsMessage && (
                <p role={vcardsMessage.erreur ? "alert" : "status"} className={`w-full px-1 text-center text-xs ${vcardsMessage.erreur ? "text-danger" : "text-text-muted"}`}>
                  {vcardsMessage.texte}
                </p>
              )}
            </div>
          </div>
          {fenetre === "statut" && (
            <Modale titre="Changer le statut" sousTitre={`Pour ${selected.size} sélectionné·e${selected.size > 1 ? "s" : ""}`} onClose={() => setFenetre(null)}>
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-ink px-3 py-2">
            <span className="text-xs font-medium text-text-muted">Statut :</span>
            <Select
              value={bulkStatut}
              onChange={(e) => setBulkStatut(e.target.value as BookingStatut)}
              className="w-44 text-xs"
            >
              <option value="">Choisir...</option>
              {CASTING_STATUTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
            <Button type="button" variant="secondary" disabled={pending || !bulkStatut} onClick={applyBulkStatut}>
              Appliquer à {selected.size} sélectionné{selected.size > 1 ? "s" : ""}
            </Button>
            {bulkStatutError && <span className="text-xs text-danger">{bulkStatutError}</span>}
          </div>
            </Modale>
          )}
          {fenetre === "roles" && (
            <Modale
              titre="↪ Déplacer / Ajouter dans un autre rôle"
              sousTitre={`${selected.size} profil${selected.size > 1 ? "s" : ""} de « ${role.nom} »`}
              onClose={() => setFenetre(null)}
            >
              <AutresRolesSelection
                projetId={projetId}
                roleActuelId={role.id}
                entryIds={entries.filter((e) => selected.has(e.id)).map((e) => e.id)}
                onTermine={() => {
                  setFenetre(null);
                  setSelected(new Set());
                }}
              />
            </Modale>
          )}
          {fenetre === "booking" && (
            <Modale titre="→ Envoyer en booking" sousTitre={`${idsValidesSelectionnes.length} profil${idsValidesSelectionnes.length > 1 ? "s" : ""} validé${idsValidesSelectionnes.length > 1 ? "s" : ""} sur ${selected.size} sélectionné${selected.size > 1 ? "s" : ""}`} onClose={() => setFenetre(null)} large>
          <EnvoyerEnBooking
            roleId={role.id}
            roleNom={role.nom}
            categorie={role.categorie_cachet}
            dateDebut={role.date_tournage}
            dateFin={role.date_tournage_fin}
            idsValides={idsValidesSelectionnes}
            nbSelection={selected.size}
          />
            </Modale>
          )}
          {fenetre === "presentiel" && (
            <Modale
              titre="📅 Placer en présentiel"
              sousTitre={`${selected.size} profil${selected.size > 1 ? "s" : ""} — ils passent en Présentiel`}
              onClose={() => setFenetre(null)}
              bloquee={pending}
            >
              {presentielJournees.length === 0 ? (
                <p className="text-sm">
                  Aucune journée de présentiel sur ce projet.{" "}
                  <Button
                    type="button"
                    variant="secondary"
                    taille="petit"
                    onClick={() => {
                      setFenetre(null);
                      router.push(adresseVoletPresentiel(), { scroll: false });
                    }}
                  >
                    Créer des journées et des créneaux
                  </Button>
                </p>
              ) : (
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap gap-2">
                    {presentielJournees.map((j) => {
                      const libres = j.creneaux.reduce((n, c) => n + Math.max(0, c.capacite - c.occupants.length), 0);
                      const actif = presentielJourneeId === j.id;
                      return (
                        <button
                          key={j.id}
                          type="button"
                          aria-pressed={actif}
                          onClick={() => {
                            setPresentielJourneeId(j.id);
                            setPresentielResult(null);
                            setPresentielError(null);
                          }}
                          className={cn(
                            "flex flex-col items-center rounded-xl border-2 px-4 py-2 text-sm font-semibold transition-colors",
                            actif ? "border-text bg-text text-ink" : "border-border-strong text-text hover:border-text"
                          )}
                        >
                          📅 {jourCourt(j.date)}
                          <span className="text-[11px] font-medium">
                            {libres} place{libres > 1 ? "s" : ""} libre{libres > 1 ? "s" : ""}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {selectedJournee && (
                    <>
                      <p className="text-xs text-text-muted">Choisis le créneau (ils y vont tous) :</p>
                      <div className="flex flex-wrap gap-2">
                        {selectedJournee.creneaux.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            disabled={pending}
                            title={c.occupants.length > 0 ? `Déjà là : ${c.occupants.join(", ")}` : "Personne pour l'instant"}
                            onClick={() => placerSelection(c.id)}
                            className="flex flex-col items-center rounded-xl border-2 border-border-strong px-3 py-1.5 text-sm font-semibold hover:border-text disabled:opacity-60"
                          >
                            {c.heure_debut.slice(0, 5).replace(":", "h")} – {c.heure_fin.slice(0, 5).replace(":", "h")}
                            <span className="text-[11px] font-medium">
                              {c.occupants.length}/{c.capacite}
                            </span>
                          </button>
                        ))}
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => placerSelection(null)}
                          className="rounded-xl border-2 border-dashed border-border-strong px-3 py-1.5 text-sm font-medium hover:border-text disabled:opacity-60"
                        >
                          Ce jour, heure à fixer
                        </button>
                      </div>
                    </>
                  )}
                  {presentielResult && (
                    <p role="status" className="text-sm font-semibold">
                      {presentielResult}
                    </p>
                  )}
                  {presentielError && (
                    <p role="alert" className="text-sm text-danger">
                      {presentielError}
                    </p>
                  )}
                </div>
              )}
            </Modale>
          )}
          {messageOuvert && (
            <Modale
              titre={modeMessage === "selftape" ? "📹 Demander une selftape (avec le lien)" : modeMessage === "convocation" ? "📨 Convocation au casting présentiel" : "💬 Message"}
              sousTitre={
                modeMessage === "convocation"
                  ? `${nbPlacesSelection} profil${nbPlacesSelection > 1 ? "s" : ""} avec un jour de présentiel sur ${selected.size} sélectionné·e${selected.size > 1 ? "s" : ""} — jour, heure et lieu remplis pour chacun·e`
                  : `Pour ${selected.size} sélectionné·e${selected.size > 1 ? "s" : ""}`
              }
              onClose={() => setMessageOuvert(false)}
              large
            >
            <div className="flex flex-col gap-3">
              {lienDansMessage && dejaEnvoyes.length > 0 && (
                <div className="flex flex-col gap-2 rounded-lg border-2 border-yellow bg-ink px-3 py-2">
                  {aRouvrir.length > 0 && (
                    <>
                      <p className="text-sm font-semibold">
                        {aRouvrir.length} profil{aRouvrir.length > 1 ? "s ont" : " a"} déjà envoyé leur selftape : à rouvrir avant d&apos;envoyer le lien
                      </p>
                      <p className="text-xs text-text-muted">
                        Sinon leur lien affichera « Déjà envoyé ». Rouvrir fait refonctionner le même lien ; leurs fichiers déjà reçus restent visibles
                        jusqu&apos;à ce qu&apos;ils en renvoient, et « À traiter » / « Complet » repassent en « Incomplet ». Les envois sont bloqués tant
                        que ce n&apos;est pas fait.
                      </p>
                      <p className="text-xs text-text-muted">{aRouvrir.map((e) => nomComplet(e.figurants)).join(", ")}</p>
                      <div>
                        <Button type="button" variant="secondary" disabled={pending} onClick={rouvrirEnvois}>
                          Rouvrir l&apos;envoi pour {aRouvrir.length} profil{aRouvrir.length > 1 ? "s" : ""}
                        </Button>
                      </div>
                    </>
                  )}
                  {nonRouvrables.length > 0 && (
                    <p className="text-xs text-text-muted">
                      Lien fermé pour {nonRouvrables.map((e) => nomComplet(e.figurants)).join(", ")} (validé, confirmé, indisponible ou annulé) : change d&apos;abord
                      leur statut si tu veux qu&apos;ils renvoient quelque chose.
                    </p>
                  )}
                </div>
              )}
              {envoiBloque && <p className="text-sm font-medium text-danger">Rouvre d&apos;abord l&apos;envoi des profils ci-dessus avant d&apos;envoyer le lien.</p>}
              {aCompleter && <p className="text-sm font-medium text-danger">Remplace le passage « {MARQUE_A_REMPLIR} » par tes indications avant d&apos;envoyer.</p>}
              {reouvertureMessage && <p role="status" className="text-sm text-text">{reouvertureMessage}</p>}
              {sendError && <p className="text-sm text-danger">{sendError}</p>}
              {(() => {
                const horsEquipe = entries.filter((e) => selected.has(e.id) && e.hors_equipe);
                if (horsEquipe.length === 0) return null;
                return (
                  <p role="note" className="rounded-lg border border-border-strong px-3 py-2 text-sm text-text">
                    <strong>⚠️ {horsEquipe.map((e) => nomComplet(e.figurants)).join(", ")}</strong>{" "}
                    {horsEquipe.length > 1 ? "sont des comédien·nes" : "est un·e comédien·ne"} d&apos;une autre équipe : ton
                    compte ne peut pas {horsEquipe.length > 1 ? "leur" : "lui"} écrire. Demande à un·e administrateur·rice de
                    te rattacher à cette équipe (Admin → <em>Rattacher à mon équipe</em>), puis recharge la page.
                    {horsEquipe.length < selected.size ? " Les autres profils reçoivent le message normalement." : ""}
                  </p>
                );
              })()}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-text-muted">Modèle :</span>
                {modeMessage === "selftape" ? (
                  <>
                    <button
                      type="button"
                      onClick={applyInviteTemplate}
                      className="rounded-full border border-coral/60 bg-coral/10 px-3 py-1 text-xs font-medium text-coral hover:bg-coral/20"
                    >
                      Invitation (avec le lien)
                    </button>
                    <button
                      type="button"
                      onClick={applyRelanceTemplate}
                      className="rounded-full border border-coral/60 bg-coral/10 px-3 py-1 text-xs font-medium text-coral hover:bg-coral/20"
                    >
                      Relance avec nouvelles indications
                    </button>
                  </>
                ) : modeMessage === "convocation" ? (
                  <button
                    type="button"
                    onClick={applyConvocationTemplate}
                    className="rounded-full border border-coral/60 bg-coral/10 px-3 py-1 text-xs font-medium text-coral hover:bg-coral/20"
                  >
                    Convocation présentiel
                  </button>
                ) : (
                  nbPlacesSelection > 0 && (
                    <button
                      type="button"
                      onClick={() => ouvrirMessage("convocation")}
                      className="rounded-full border border-coral/60 bg-coral/10 px-3 py-1 text-xs font-medium text-coral hover:bg-coral/20"
                    >
                      📨 Passer en convocation présentiel
                    </button>
                  )
                )}
                <button
                  type="button"
                  onClick={() => applyTemplate()}
                  className="rounded-full border border-border-strong px-3 py-1 text-xs font-medium text-text hover:text-text"
                >
                  Vierge
                </button>
                {templates.length > 0 && (
                  // Liste déroulante plutôt qu'une pastille par modèle : une vingtaine de modèles poussaient le message hors de l'écran.
                  <Select
                    value=""
                    onChange={(e) => {
                      const t = templates.find((x) => x.id === e.target.value);
                      if (t) applyTemplate(t);
                    }}
                    className="w-60 text-xs"
                    aria-label="Autres modèles"
                  >
                    <option value="">Autres modèles…</option>
                    {templates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {nomModele(t)}
                      </option>
                    ))}
                  </Select>
                )}
              </div>
              <Input value={bulkSubject} onChange={(e) => setBulkSubject(e.target.value)} placeholder="Sujet" />
              <textarea
                value={bulkMessage}
                onChange={(e) => setBulkMessage(e.target.value)}
                rows={8}
                className="w-full rounded-lg border border-border bg-ink px-3 py-2 text-sm outline-none focus:border-coral"
              />
              {role.pdf_filename && (
                <p className="flex flex-wrap items-center gap-2 text-xs text-text-muted">
                  📎 {role.pdf_filename} sera joint automatiquement.
                  <BoutonApercuPdf source={{ url: `/casting/roles/${role.id}/pdf` }} titre={role.pdf_filename} />
                </p>
              )}
              <div className="flex flex-col gap-2">
                {entries
                  .filter((e) => selected.has(e.id))
                  .map((e) => (
                    <div key={e.id} className="flex items-center justify-between gap-2 text-sm">
                      <span>
                        {nomComplet(e.figurants)}
                        {e.hors_equipe ? (
                          <span className="ml-2 text-xs font-medium text-text">— autre équipe : envoi impossible</span>
                        ) : !e.figurants?.email && !e.figurants?.agent_email && (
                          <span className="ml-2 text-xs text-text-muted">Pas d&apos;email</span>
                        )}
                        {!e.hors_equipe && e.figurants?.agent_email && (
                          <span className="ml-2 text-xs text-text-muted">
                            {e.figurants?.email ? "— agent en copie" : "— envoyé à l'agent (pas de contact direct)"}
                          </span>
                        )}
                        {modeMessage === "convocation" && !presentielAssignments.has(e.figurant_id) && (
                          <span className="ml-2 text-xs font-medium text-text">— pas de jour de présentiel : place-le·la d&apos;abord (📅 sur sa carte)</span>
                        )}
                        {dejaConvoque(e) && (
                          <span className="ml-2 text-xs font-medium text-text">
                            — déjà convoqué·e le {jourCourtIso(presentielAssignments.get(e.figurant_id)!.convocationEnvoyeeLe!)}
                          </span>
                        )}
                        {presentielAssignments.get(e.figurant_id) && (
                          <span className="ml-2 text-xs text-text-muted">
                            — {presentielAssignments.get(e.figurant_id)!.dateLabel}
                            {presentielAssignments.get(e.figurant_id)!.heureLabel
                              ? ` ${presentielAssignments.get(e.figurant_id)!.heureLabel}`
                              : ""}
                          </span>
                        )}
                      </span>
                      <Button
                        type="button"
                        variant={estEnvoye(e.id) ? "ghost" : "secondary"}
                        disabled={!joignable(e) || !bulkMessage.trim() || envoiBloque || aCompleter}
                        onClick={() => sendTo(e)}
                      >
                        <LibelleEnvoi etat={estEnvoye(e.id) ? "envoye" : envoiIds.has(e.id) ? "envoi" : "pret"}>
                          {dejaConvoque(e) ? "Renvoyer" : "Envoyer"} à {formatPrenom(e.figurants?.prenom)}
                        </LibelleEnvoi>
                      </Button>
                    </div>
                  ))}
              </div>
              <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-3">
                <Button type="button" variant="ghost" onClick={() => setMessageOuvert(false)}>
                  Fermer
                </Button>
                <EnvoyerTextos
                  libelle={`📱 En textos (${selected.size})`}
                  disabled={!bulkMessage.trim() || envoiBloque || aCompleter}
                  onEnvoye={(cles) => {
                    enregistrerDernierMessage(memoireMessage, bulkSubject, bulkMessage);
                    noterConvocations(cles);
                  }}
                  destinataires={entries
                    .filter((e) => selected.has(e.id) && e.figurants && !e.hors_equipe && (modeMessage !== "convocation" || presentielAssignments.has(e.figurant_id)))
                    .map((e) => ({
                      nom: nomComplet(e.figurants),
                      telephone: e.figurants!.telephone,
                      texte: substituteTokens(bulkMessage, tokens(e)),
                      cle: e.id,
                      figurantId: e.figurant_id,
                      projetId,
                    }))}
                />
                <Button
                  type="button"
                  disabled={!bulkMessage.trim() || envoiBloque || aCompleter || !entries.some((e) => selected.has(e.id) && joignable(e) && !dejaConvoque(e))}
                  onClick={sendToAll}
                >
                  <LibelleEnvoi etat={envoiTous ? "envoi" : "pret"}>
                    {modeMessage === "convocation" ? "Convoquer tous ceux qui ne l'ont pas été" : "Envoyer à tous"}
                  </LibelleEnvoi>
                </Button>
              </div>
            </div>
            </Modale>
          )}
        </>
      )}
        </>
      )}
    </Card>
  );
}
