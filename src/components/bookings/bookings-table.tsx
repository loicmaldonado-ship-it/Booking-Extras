"use client";

import { useRetourAvion } from "@/components/ui/use-retour-avion";
import { lancerAvions, lancerEnvolVers, lancerLettre, lancerVague, lancerVagueCoches } from "@/components/ui/effets";
import { useConfirmation } from "@/components/ui/confirmation";
import { SelectMenu } from "@/components/ui/menu-choix";
import { nomComplet, formatPrenom, comparerNoms } from "@/lib/noms";
import { paquets } from "@/lib/paquets";
import { lotsDeRetour, resumeModification, type Modification, type ValeursBooking } from "@/lib/bookings/annuler-regles";
import { PhotosTrombiPicker } from "@/components/bookings/photos-trombi-picker";
import { Fragment, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { BOUTON_DICTEE_DISCRET, BoutonDictee, ZONE_DICTEE_DISCRETE } from "@/components/ui/dictee";
import { ajouterDictee } from "@/lib/dictee/dictee-regles";
import { useRouter } from "next/navigation";
import Link from "@/components/ui/lien";
import Image from "@/components/ui/image";
import { ZoomableImage, ZoomButton } from "@/components/ui/zoomable-image";
import { MenuStatut } from "@/components/ui/menu-statut";
import { Badge } from "@/components/ui/card";
import { AnchorButton, Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Modale } from "@/components/ui/modale";
import { EnvoyerTextos } from "@/components/textos/envoyer-textos";
import { enregistrerDernierMessage, lireDernierMessage } from "@/lib/messages/derniers-actions";
import { cn } from "@/lib/cn";
import {
  bulkUpdateBookings,
  recordBookingMessage,
  sendBulkConvocations,
  sendEspacePersoLinkBulk,
  resetConvocationEnvoyee,
  retirerBookings,
} from "@/lib/bookings/actions";
import { applyIndemniteToBookings } from "@/lib/indemnites/actions";
import type { ProjetIndemnite } from "@/lib/indemnites/types";
import { applyMajorationToBookings } from "@/lib/bareme/actions";
import { formatMajorationValeur, type BaremeMajoration, type MajorationValeurType } from "@/lib/bareme/types";
import { AddToJourneeBar } from "@/components/bookings/add-to-journee-bar";
import { DemanderDispos } from "@/components/sondages/demander-dispos";
import { ChangeDateBar } from "@/components/bookings/change-date-bar";
import { BulleReponses, FenetreReponses } from "@/components/bookings/bulles-reponses";
import { grouperReponses, personneSuivante } from "@/lib/bookings/reponses";
import { mettreBookingsEnReserve } from "@/lib/reserve/actions";
import { ajouterPartenaireALaJournee, mettreEnCouple, separerCouple } from "@/lib/bookings/couples-actions";
import { choixCouple, couplesIncomplets, neVientPlus, type LigneCouple } from "@/lib/bookings/couples-regles";
import { compterGenres, listeCourte, phraseAilleurs, rienAVerifier, verifierConvocations } from "@/lib/bookings/journee-regles";
import { MEMOIRE_STYLE_CARTES, STYLES_CARTES, grilleCartes, styleCartesLu, type StyleCartes } from "@/lib/bookings/cartes-trombi-regles";
import { DernierEchangeLigne } from "@/components/messages/dernier-echange";
import { phraseMailRevenu, type MailRevenu } from "@/lib/email/mail-revenu-regles";
import type { DernierEchange } from "@/lib/messages/dernier-echange-regles";
import { AddToCastingBar } from "@/components/casting/add-to-casting-bar";
import { checkEmailReplies, clearUnreviewedReplies, lireReponsesJournee } from "@/lib/bookings/inbox-actions";
import { ReleveTextos } from "@/components/textos/releve-textos";
import { sendFigurantsToEssayage } from "@/lib/essayages/actions";
import { toggleMessageRepondu } from "@/lib/figurants/messages-actions";
import type { InboxReply } from "@/lib/email/inbox";
import { STATUTS, type BookingStatut, type CovoiturageRole } from "@/lib/bookings/types";
import { CACHETS } from "@/lib/candidatures/types";
import { computeAge } from "@/lib/documents/fields";
import { BoutonEssai } from "@/components/messages/bouton-essai";
import { buildConvocationMailto, formatHeure, substituteTokens, type ConvocationSettings } from "@/lib/bookings/convocation";
import { projetNomPublic } from "@/lib/projets/types";
import { DecalerConvocation } from "@/components/bookings/decaler-convocation";
import { PrevenirChangement, type PersonneAPrevenir } from "@/components/bookings/prevenir-changement";
import { changementDepuisAnnonce, phrasesChangement } from "@/lib/bookings/annonce-regles";
import { personnesDecalage } from "@/lib/bookings/decalage-regles";
import { ContactIcons } from "@/components/ui/contact-icons";
import { PreviewButton, type PreviewItem } from "@/components/figurants/figurant-preview-modal";
import { BoutonPartenaire } from "@/components/figurants/bouton-partenaire";
import { FIGURANT_MESSAGE_CATEGORIES, type FigurantMessageCategorie } from "@/lib/candidats/types";
import { formatDateTime as formatMessageDateTime, formatDelai, formatDateLong } from "@/lib/format-date";
import type { Genre, PhotoType } from "@/lib/figurants/types";
import { toGalleryPhotos, galleryIndexOfUrl } from "@/lib/figurants/photo-labels";
import { nomModele, type MessageTemplate } from "@/lib/templates/types";
import { TempsTravailMineur } from "@/components/minors/temps-travail";
import { alerteJour, dateFr, moins16DansLaJournee, moinsDe16Le, phraseDossier, type DossierMineur } from "@/lib/minors/seize-ans-regles";
import { todayInParis } from "@/lib/minors/model";
import { PiecesDuMessage } from "@/components/pieces/pieces-du-message";
import { texteAvecLiens, type PieceJointe } from "@/lib/pieces/types";
import { prolongerPiecesEnvoi } from "@/lib/pieces/actions";
import { useNouveaux } from "@/components/ui/use-nouveaux";
import { LibelleEnvoi } from "@/components/ui/libelle-envoi";
import { BarreProgression } from "@/components/ui/barre-progression";

export type MessageRow = {
  id: string;
  sender: "staff" | "figurant";
  categorie: FigurantMessageCategorie;
  sujet: string | null;
  corps: string;
  created_at: string;
  repondu: boolean;
  // Réponse importée d'une boîte Gmail (relève automatique).
  mail_message_id?: string | null;
  lu_gmail_le?: string | null;
  // Membre de l'équipe qui l'a envoyé.
  auteur?: string | null;
  // Date de la journée du booking auquel le message est rattaché (historique rangé par journée).
  journee?: string | null;
};

// Mail (Mac) n'a pas d'URL publique pour ouvrir une recherche pré-remplie
// (contrairement à Gmail) — on copie donc le texte pour un collage manuel
// dans la barre de recherche de l'app mail/SMS.
async function copyTextToClipboard(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    try {
      document.execCommand("copy");
    } catch {
      // Aucun mécanisme de copie disponible dans ce navigateur.
    }
    document.body.removeChild(textarea);
  }
}

// Rouvrir la candidature d'origine (message, photos, réponses) dans un
// nouvel onglet, sans quitter la journée.
const simplifier = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function LienCandidature({ id }: { id: string }) {
  return (
    <a
      href={`/candidatures/${id}`}
      target="_blank"
      rel="noopener"
      className="rounded-full border border-border-strong px-2 py-0.5 text-[11px] font-medium text-text hover:border-coral/60"
      title="Voir sa candidature (message, photos, réponses)"
    >
      📄 Candidature
    </a>
  );
}

// Avis de la MES (🎬) sur un profil de la journée.
function BadgeMesBooking({ mes }: { mes: Row["mes"] }) {
  if (!mes?.vote) return null;
  return (
    <span
      className={cn(
        "rounded-full px-2 py-0.5 text-[11px] font-semibold",
        mes.vote === "oui" ? "bg-turquoise text-white" : mes.vote === "non" ? "bg-danger/15 text-danger" : "bg-yellow/25 text-yellow"
      )}
      title={mes.note ? `${mes.qui} : « ${mes.note} »` : mes.qui}
    >
      🎬 {mes.vote === "oui" ? "Validé MES" : mes.vote === "non" ? "Écarté MES" : "Peut-être MES"}
    </span>
  );
}

export type Row = {
  id: string;
  // Couple (candidature à deux sur ce projet) : le ou la partenaire, qu'il ou elle soit dans cette journée ou non.
  // `manuel` : couple posé par l'équipe (« 👫 Mettre en couple »), qui se sépare depuis la barre de sélection.
  partenaire?: { id: string; prenom: string; nom: string; ville: string | null; portraitUrl: string | null; manuel?: boolean } | null;
  // Candidature d'origine (annonce de ce projet), pour la rouvrir.
  candidatureId?: string | null;
  // Dernier avis de la MES sur le lien de validation du projet.
  mes?: { vote: "oui" | "peut" | "non" | null; qui: string; note: string } | null;
  figurant_id?: string;
  date: string;
  heure_convocation: string | null;
  fonction: string | null;
  cachet: string | null;
  statut: BookingStatut;
  convocation_envoyee: boolean;
  convocation_envoyee_le?: string | null;
  // L'heure et le lieu tels qu'annoncés dans la convocation (31/12/2026) : s'ils ont changé depuis, la carte le dit.
  annonce_le?: string | null;
  heure_annoncee?: string | null;
  lieu_annonce?: string | null;
  reponse_recue: boolean;
  reponse_recue_le?: string | null;
  // Accepté la proposition de booking (case « Répondu booking » → CONFIRMÉ).
  reponse_booking?: boolean;
  // Pointage le jour J : heure d'arrivée sur le plateau (null = pas pointé·e).
  arrive_le?: string | null;
  notes: string | null;
  covoiturage_role?: CovoiturageRole | null;
  covoiturage_lieu_depart?: string | null;
  covoiturage_conducteur_id?: string | null;
  figurants: {
    prenom: string;
    nom: string;
    ville: string | null;
    code_postal: string | null;
    email: string | null;
    telephone: string | null;
    genre: Genre | null;
    date_naissance: string | null;
    compte_myrole?: boolean;
    a_vehicule?: boolean | null;
    vehicule_velo?: boolean;
    vehicule_moto?: boolean;
    vehicule_scooter?: boolean;
    vehicule_voiture?: boolean;
  } | null;
  projets: { nom: string; confidentiel: boolean; nom_code?: string | null; lieu: string | null; signature: string | null } | null;
  portraitUrl: string | null;
  photos?: { url: string | null; type: PhotoType }[];
  essaiOk?: boolean;
  numeroCostume?: string | null;
  indispoMotif?: string | null;
  raccord?: boolean;
  autresDates?: { date: string; statut: string }[];
  // Autres projets (visibles par la personne connectée) où la personne vient le même jour.
  ailleurs?: string[];
  // Dernier message envoyé ou reçu sur ce projet, et adresse mail qui ne marche pas.
  echange?: DernierEchange | null;
  mailRevenu?: MailRevenu | null;
  // Mineur·e : où en est son dossier sur ce projet (null pour les majeur·es).
  dossierMineur?: DossierMineur | null;
  indemnites?: { id: string; label: string; montant: number }[];
  majorations?: { id: string; label: string; valeur_type: MajorationValeurType; valeur: number | null }[];
};

// Petit badge "R" pour repérer en un coup d'œil un jour de suite (raccord) —
// la personne a déjà une journée antérieure sur ce même projet. Cliquable
// pour dérouler toutes ses dates sur ce projet avec leur statut.
function RaccordBadge({ expanded, onToggle }: { expanded: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onToggle();
      }}
      title="Raccord — cliquer pour voir toutes ses dates sur ce projet"
      className={cn(
        "inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-bold leading-none",
        expanded ? "bg-ink text-coral ring-1 ring-coral" : "bg-coral text-ink"
      )}
    >
      R
    </button>
  );
}

function RaccordDatesList({ dates }: { dates: { date: string; statut: string }[] }) {
  if (dates.length === 0) return null;
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-coral/30 bg-coral/5 px-2 py-1.5 text-[11px]">
      <span className="font-medium text-text-muted">Autres dates sur ce projet :</span>
      {[...dates]
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((d) => (
          <span key={d.date} className="flex items-center justify-between gap-2">
            <span>{d.date}</span>
            <span className="text-text-muted">{d.statut}</span>
          </span>
        ))}
    </div>
  );
}

function covoiturageReminderLine(r: Row, rows: Row[]): string | null {
  if (r.covoiturage_role === "conducteur") {
    const passagers = rows.filter((p) => p.covoiturage_conducteur_id === r.figurant_id);
    if (passagers.length === 0) return null;
    const noms = passagers.map((p) => p.figurants?.prenom).filter(Boolean).join(", ");
    return `Rappel covoiturage : vous conduisez ${noms}. Départ : ${r.covoiturage_lieu_depart ?? "à confirmer"}.`;
  }
  if (r.covoiturage_role === "passager" && r.covoiturage_conducteur_id) {
    const chauffeur = rows.find((c) => c.figurant_id === r.covoiturage_conducteur_id);
    if (!chauffeur?.figurants) return null;
    const tel = chauffeur.figurants.telephone ? ` (${chauffeur.figurants.telephone})` : "";
    return `Rappel covoiturage : vous êtes avec ${nomComplet(chauffeur.figurants)}${tel}. Départ : ${chauffeur.covoiturage_lieu_depart ?? "à confirmer"}.`;
  }
  return null;
}

export function rowTokens(r: Row, journeeLieu?: string | null) {
  // Raccord : le token {date} liste toutes ses dates sur ce projet plutôt
  // que juste celle de cette journée — pour un profil CONFIRMÉ, seulement
  // ses dates confirmées (pas une journée où il est indispo) ; sinon toutes
  // celles encore en cours (ni annulées, ni indispo, ni à rebooker).
  const EXCLUS = new Set(["annulé", "indisponible", "a_rebooker"]);
  const autresDates = (r.autresDates ?? [])
    .filter((d) => (r.statut === "confirmé" ? d.statut === "confirmé" : !EXCLUS.has(d.statut)))
    .map((d) => d.date);
  const allDates = Array.from(new Set([r.date, ...autresDates])).sort();

  return {
    prenom: formatPrenom(r.figurants?.prenom),
    projet: projetNomPublic(r.projets, "notre tournage"),
    date: allDates.map((d) => formatDateLong(d)).join(", "),
    lieu: journeeLieu || r.projets?.lieu || "",
    cachet: r.cachet ?? "",
    fonction: r.fonction ?? "",
    // Son heure de convocation ce jour-là : après un « ⏱ Décaler la convocation », c'est la nouvelle.
    heure: r.heure_convocation ? formatHeure(r.heure_convocation) : "",
    signature: r.projets?.signature ?? "",
  };
}

const DEFAULT_LIBRE_BODY = "Bonjour {prenom},\n\n";

const AGE_BRACKETS = [
  { key: "-18", label: "- 18 ans", test: (age: number) => age < 18 },
  { key: "18-30", label: "18-30 ans", test: (age: number) => age >= 18 && age <= 30 },
  { key: "31-50", label: "31-50 ans", test: (age: number) => age >= 31 && age <= 50 },
  { key: "51+", label: "51 ans +", test: (age: number) => age >= 51 },
] as const;

function ageBracketKey(dateNaissance: string | null): string | null {
  const age = computeAge(dateNaissance);
  if (age === null) return null;
  return AGE_BRACKETS.find((b) => b.test(age))?.key ?? null;
}

type RowChanges = Partial<{
  statut: BookingStatut;
  fonction: string | null;
  cachet: string | null;
  heure_convocation: string | null;
  reponse_recue: boolean;
  reponse_booking: boolean;
  notes: string | null;
}>;
type Dimension = "fonction" | "cachet" | "statut" | "sexe" | "age" | "heure" | "repondu" | "vehicule" | "myrole";

const GROUP_DIMENSIONS: { key: Dimension; label: string }[] = [
  { key: "fonction", label: "Fonction" },
  { key: "cachet", label: "Cachet" },
  { key: "statut", label: "Statut" },
  { key: "sexe", label: "Genre" },
  { key: "age", label: "Âge" },
  { key: "heure", label: "Heure" },
  { key: "repondu", label: "Répondu convocation" },
  { key: "vehicule", label: "Véhicule" },
  { key: "myrole", label: "Myrole" },
];

// Dimensions transposables telles quelles vers le tri additif des documents
// (trombis/fiches) — "statut" n'existe pas là-bas, ces docs ne montrant que
// des bookings confirmés.
const DOCUMENT_SORT_DIMENSIONS = new Set<Dimension>(["fonction", "cachet", "sexe", "age", "heure"]);

// Chaque statut a un ton (voir STATUTS) qu'on rend visible directement sur la
// ligne/carte, pas seulement dans la petite pastille du select — pour repérer
// d'un coup d'œil les groupes de statuts (tous les confirmé, etc.) même hors
// tri par statut.
const STATUT_ROW_CLASSES: Record<string, { rowBorderL: string; rowBg: string; cardBorder: string; cardBg: string }> = {
  default: { rowBorderL: "border-l-border", rowBg: "", cardBorder: "border-border", cardBg: "bg-ink-raised" },
  coral: { rowBorderL: "border-l-coral", rowBg: "bg-coral/5", cardBorder: "border-coral/40", cardBg: "bg-coral/10" },
  turquoise: { rowBorderL: "border-l-turquoise", rowBg: "bg-turquoise/5", cardBorder: "border-turquoise/40", cardBg: "bg-turquoise/10" },
  confirme: { rowBorderL: "border-l-turquoise", rowBg: "bg-turquoise/20", cardBorder: "border-turquoise", cardBg: "bg-turquoise/25" },
  yellow: { rowBorderL: "border-l-yellow", rowBg: "bg-yellow/5", cardBorder: "border-yellow/40", cardBg: "bg-yellow/10" },
  danger: { rowBorderL: "border-l-danger", rowBg: "bg-danger/5", cardBorder: "border-danger/40", cardBg: "bg-danger/10" },
  indispo: { rowBorderL: "border-l-danger", rowBg: "bg-danger/20", cardBorder: "border-danger", cardBg: "bg-danger/25" },
  orange: { rowBorderL: "border-l-[#c2410c]", rowBg: "bg-[#c2410c]/10", cardBorder: "border-[#c2410c]", cardBg: "bg-[#c2410c]/15" },
  bleu: { rowBorderL: "border-l-[#1e3a8a]", rowBg: "bg-[#1e3a8a]/10", cardBorder: "border-[#1e3a8a]", cardBg: "bg-[#1e3a8a]/15" },
  rougePale: { rowBorderL: "border-l-[#f4a3a3]", rowBg: "bg-[#fbd5d5]/40", cardBorder: "border-[#f4a3a3]", cardBg: "bg-[#fbd5d5]/50" },
  jaune: { rowBorderL: "border-l-[#eab308]", rowBg: "bg-[#fde047]/20", cardBorder: "border-[#eab308]", cardBg: "bg-[#fde047]/30" },
  violet: { rowBorderL: "border-l-[#6d28d9]", rowBg: "bg-[#6d28d9]/10", cardBorder: "border-[#6d28d9]", cardBg: "bg-[#6d28d9]/15" },
};

function statutRowClasses(statut: BookingStatut) {
  const tone = STATUTS.find((s) => s.value === statut)?.tone ?? "default";
  return STATUT_ROW_CLASSES[tone] ?? STATUT_ROW_CLASSES.default;
}

type Group = { label: string | null; rows: Row[] };

function dimensionLabel(r: Row, dimension: Dimension) {
  if (dimension === "statut") return STATUTS.find((s) => s.value === r.statut)?.label ?? r.statut;
  if (dimension === "fonction") return r.fonction ?? "Sans fonction";
  if (dimension === "cachet") return r.cachet ?? "Sans cachet";
  if (dimension === "sexe") return r.figurants?.genre ?? "Non renseigné";
  if (dimension === "heure") return r.heure_convocation ? r.heure_convocation.slice(0, 5) : "Sans heure";
  if (dimension === "repondu") return r.reponse_recue ? "Répondu convocation" : "Pas répondu convocation";
  if (dimension === "myrole") return r.figurants?.compte_myrole ? "Avec compte Myrole" : "Sans compte Myrole";
  if (dimension === "vehicule") {
    const f = r.figurants;
    if (!f || f.a_vehicule === null || f.a_vehicule === undefined) return "Véhicule non renseigné";
    if (!f.a_vehicule) return "Sans véhicule";
    const types = [f.vehicule_voiture && "Voiture", f.vehicule_velo && "Vélo", f.vehicule_moto && "Moto", f.vehicule_scooter && "Scooter"].filter(
      Boolean
    );
    return types.length > 0 ? types.join(" + ") : "Véhicule (type non précisé)";
  }
  const bracket = AGE_BRACKETS.find((b) => b.key === ageBracketKey(r.figurants?.date_naissance ?? null));
  return bracket?.label ?? "Âge non renseigné";
}

function nowIso() {
  return new Date().toISOString();
}

// Convocations envoyées en général la veille du tournage — le délai qui
// compte est en minutes/heures, pas en jours.
function convocationDelai(r: Row, now: string): { text: string; muted?: boolean } | null {
  if (r.reponse_recue && r.reponse_recue_le && r.convocation_envoyee_le) {
    return { text: `Répondu en ${formatDelai(r.convocation_envoyee_le, r.reponse_recue_le)}` };
  }
  if (!r.reponse_recue && r.convocation_envoyee && r.convocation_envoyee_le) {
    return { text: `Envoyée il y a ${formatDelai(r.convocation_envoyee_le, now)}`, muted: true };
  }
  return null;
}

function repondusSuffix(rowsList: Row[]) {
  const concernes = rowsList.filter((r) => r.convocation_envoyee);
  if (concernes.length === 0) return "";
  const repondus = concernes.filter((r) => r.reponse_recue).length;
  return ` — ${repondus}/${concernes.length} répondu${repondus > 1 ? "s" : ""}`;
}

// Tri/regroupement additif : chaque dimension cliquée s'ajoute à la liste,
// dans l'ordre de clic — la première groupe en premier, la suivante affine
// chaque groupe. Liste vide = pas de groupement (ordre par défaut).
// Couple : le ou la partenaire vient juste après la première des deux personnes dans l'ordre de la liste (les autres
// ne bougent pas). Sans effet quand l'autre n'est pas dans le même groupe.
export function rapprocherCouples<T extends { figurant_id?: string; partenaire?: { id: string } | null }>(rows: T[]): T[] {
  if (!rows.some((r) => r.partenaire)) return rows;
  const parFigurant = new Map(rows.filter((r) => r.figurant_id).map((r) => [r.figurant_id!, r]));
  const places = new Set<T>();
  const resultat: T[] = [];
  for (const r of rows) {
    if (places.has(r)) continue;
    places.add(r);
    resultat.push(r);
    const autre = r.partenaire ? parFigurant.get(r.partenaire.id) : undefined;
    if (autre && !places.has(autre)) {
      places.add(autre);
      resultat.push(autre);
    }
  }
  return resultat;
}

function groupRows(rows: Row[], dims: Dimension[]): Group[] {
  const map = new Map<string, Row[]>();
  for (const r of rows) {
    const key = dims.map((d) => dimensionLabel(r, d)).join(" · ");
    const list = map.get(key) ?? [];
    list.push(r);
    map.set(key, list);
  }
  return Array.from(map.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([label, groupRows]) => ({ label, rows: groupRows }));
}

const fieldClass =
  "w-full rounded-lg border border-border bg-ink px-2 py-1.5 text-xs outline-none focus:border-coral disabled:opacity-60";

const STATUTS_ARCHIVES = new Set<BookingStatut>(["indisponible", "annulé"]);

// « 34 ans · Montreuil » sous le nom, pour voir l'âge d'un coup d'œil.
const NOUVELLE_FONCTION = "__nouvelle__";

// Fonction d'un profil : déroulant qui propose d'abord les besoins de la
// journée (ajoutés au-dessus), puis les autres fonctions du projet, ou une
// nouvelle fonction tapée à la main.
function FonctionSelect({
  value,
  besoins,
  autres,
  onChange,
  disabled,
  className,
  videLabel = "Fonction…",
}: {
  value: string | null;
  besoins: string[];
  autres: string[];
  onChange: (fonction: string | null) => void;
  disabled?: boolean;
  className?: string;
  videLabel?: string;
}) {
  const [saisie, setSaisie] = useState(false);
  // Option correspondante, même si la casse diffère (anciennes saisies).
  const option = value ? [...besoins, ...autres].find((f) => f.toLowerCase() === value.trim().toLowerCase()) : undefined;
  const connue = !value || !!option;

  if (saisie) {
    return (
      <input
        autoFocus
        placeholder="Nouvelle fonction…"
        disabled={disabled}
        className={className}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") setSaisie(false);
        }}
        onBlur={(e) => {
          const v = e.target.value.trim();
          setSaisie(false);
          if (v && v !== value) onChange(v);
        }}
      />
    );
  }

  return (
    <SelectMenu
      value={option ?? value ?? ""}
      disabled={disabled}
      className={className}
      onChange={(e) => {
        if (e.target.value === NOUVELLE_FONCTION) setSaisie(true);
        else onChange(e.target.value || null);
      }}
    >
      <option value="">{videLabel}</option>
      {!connue && value && <option value={value}>{value}</option>}
      {besoins.length > 0 && (
        <optgroup label="Besoins de la journée">
          {besoins.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </optgroup>
      )}
      {autres.length > 0 && (
        <optgroup label={besoins.length > 0 ? "Autres fonctions du projet" : "Fonctions du projet"}>
          {autres.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </optgroup>
      )}
      <option value={NOUVELLE_FONCTION}>➕ Nouvelle fonction…</option>
    </SelectMenu>
  );
}

// Notes du profil sur ce booking (spécificités, retours…), comme sur les
// cartes de casting : enregistrées en quittant le champ.
function NotesBooking({ r, disabled, onSave }: { r: Row; disabled: boolean; onSave: (notes: string | null) => void }) {
  const champ = useRef<HTMLTextAreaElement>(null);
  const enregistrer = () => {
    const value = champ.current?.value.trim() || null;
    if (value !== r.notes) onSave(value);
  };
  return (
    <div className={cn("flex flex-col gap-1", ZONE_DICTEE_DISCRETE)}>
      <textarea
        ref={champ}
        defaultValue={r.notes ?? ""}
        placeholder="Notes (spécificités...)"
        rows={2}
        disabled={disabled}
        className="w-full resize-none rounded-lg border border-border bg-ink px-2 py-1.5 text-xs outline-none focus:border-coral disabled:opacity-60"
        onBlur={enregistrer}
      />
      {/* 🎤 Dicter : visible quand on est dans le champ ; la note s'enregistre quand la dictée s'arrête. */}
      <BoutonDictee
        className={BOUTON_DICTEE_DISCRET}
        disabled={disabled}
        onTexte={(t) => {
          if (champ.current) champ.current.value = ajouterDictee(champ.current.value, t);
        }}
        onFin={enregistrer}
      />
    </div>
  );
}

function ageEtVille(r: Row) {
  const age = computeAge(r.figurants?.date_naissance ?? null);
  return [age != null ? `${age} ans` : null, r.figurants?.ville].filter(Boolean).join(" · ");
}

export function BookingsTable({
  rows,
  projetId,
  fonctionsProjet = [],
  besoinsFonctions = [],
  date,
  templates = [],
  journeeLieu = null,
  publicOrigin = "",
  convocationSettings = null,
  initialReplies = [],
  messagesByFigurant = {},
  projetIndemnites = [],
  baremeMajorations = [],
  autresJournees = [],
  piecesConvocation = [],
  piecesModeles = {},
}: {
  rows: Row[];
  projetId?: string;
  // Fonctions enregistrées du projet, proposées dans les champs Fonction.
  fonctionsProjet?: string[];
  // Fonctions des besoins de la journée, proposées en premier.
  besoinsFonctions?: string[];
  date?: string;
  templates?: MessageTemplate[];
  journeeLieu?: string | null;
  // Adresse publique du site, pour les liens « Bien reçu » du décalage de convocation.
  publicOrigin?: string;
  convocationSettings?: ConvocationSettings | null;
  initialReplies?: InboxReply[];
  messagesByFigurant?: Record<string, MessageRow[]>;
  projetIndemnites?: ProjetIndemnite[];
  baremeMajorations?: BaremeMajoration[];
  // Autres journées du projet, proposées pour "Changer de date".
  autresJournees?: string[];
  // Fichiers joints à la convocation de la journée, et à chaque modèle de message.
  piecesConvocation?: PieceJointe[];
  piecesModeles?: Record<string, PieceJointe[]>;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // Profils qui viennent d'arriver dans la journée : leur ligne « arrive » et reste encadrée un instant.
  const arrives = useNouveaux(rows.map((r) => r.id));
  // Réponse arrivée pendant que la journée est affichée : un avion revient se poser sur la carte.
  useRetourAvion(rows);
  const [repliees, setRepliees] = useState<Set<string>>(new Set());
  const [pending, startTransition] = useTransition();
  const { confirmer, fenetre } = useConfirmation();
  const [rowError, setRowError] = useState<{ id: string; message: string } | null>(null);
  const [bulkError, setBulkError] = useState<string | null>(null);
  // Dernière modification en masse (statut, fonction, cachet, heure) : gardée pour pouvoir la défaire (29/12/2026).
  const [derniere, setDerniere] = useState<{ applique: Modification; avant: Record<string, ValeursBooking>; nombre: number } | null>(null);
  const [retourInfo, setRetourInfo] = useState<string | null>(null);
  const [resetConvocationError, setResetConvocationError] = useState<string | null>(null);
  const [activeFonction, setActiveFonction] = useState<string | null>(null);
  const [activeCachet, setActiveCachet] = useState<string | null>(null);
  const [groupDims, setGroupDims] = useState<Dimension[]>(["fonction", "cachet"]);
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(new Set());
  const [showArchived, setShowArchived] = useState(false);
  const [onlyNonRepondus, setOnlyNonRepondus] = useState(false);
  const [bulkStatut, setBulkStatut] = useState("");
  const [modifierOpen, setModifierOpen] = useState(false);
  // Nombre de noms qui viennent d'être copiés (le bouton le dit pendant 3 secondes).
  const [nomsCopies, setNomsCopies] = useState(0);
  // Réponses à traiter : une bulle au-dessus de la carte de chaque personne, une fenêtre au clic (figurant_id ouvert),
  // et un bouton pour ne voir que ces profils.
  const [reponsesDe, setReponsesDe] = useState<string | null>(null);
  const [seulementReponses, setSeulementReponses] = useState(false);
  const [erreurReponse, setErreurReponse] = useState<string | null>(null);
  const [cartesDetaillees, setCartesDetaillees] = useState(false);
  const [cartesOuvertes, setCartesOuvertes] = useState<Set<string>>(new Set());
  const [recherche, setRecherche] = useState("");
  const [plusDeFiltres, setPlusDeFiltres] = useState(false);
  const [bulkFonction, setBulkFonction] = useState("");
  const [bulkCachet, setBulkCachet] = useState("");
  const [bulkHeure, setBulkHeure] = useState("");
  const [viewMode, setViewMode] = useState<"liste" | "trombi">("trombi");
  // Style des cartes du trombinoscope (30/12/2026) : classiques, Portrait ou Visages. Le choix est retenu sur ce navigateur.
  const [styleCartes, setStyleCartes] = useState<StyleCartes>("actuelles");
  useEffect(() => {
    const lecture = setTimeout(() => {
      try {
        setStyleCartes(styleCartesLu(window.localStorage.getItem(MEMOIRE_STYLE_CARTES)));
      } catch {}
    }, 0);
    return () => clearTimeout(lecture);
  }, []);
  const choisirStyleCartes = (style: StyleCartes) => {
    setStyleCartes(style);
    try {
      window.localStorage.setItem(MEMOIRE_STYLE_CARTES, style);
    } catch {}
  };
  const [essayageOpen, setEssayageOpen] = useState(false);
  const [castingOpen, setCastingOpen] = useState(false);
  const [addDatesOpen, setAddDatesOpen] = useState(false);
  // Sondage de disponibilités : demander aux personnes cochées si elles sont libres à d'autres dates (raccord…).
  const [disposOpen, setDisposOpen] = useState(false);
  // « ⏱ Décaler la convocation » sur les personnes cochées ; la fenêtre reste ouverte tant que le message n'est pas parti.
  const [decalerOpen, setDecalerOpen] = useState(false);
  const [decalerVerrou, setDecalerVerrou] = useState(false);
  const [changeDateOpen, setChangeDateOpen] = useState(false);
  const [changeDateMessage, setChangeDateMessage] = useState<string | null>(null);
  const [espacePersoOpen, setEspacePersoOpen] = useState(false);
  // Personnes cochées à l'ouverture d'une fenêtre d'action : elle les garde
  // même quand l'envoi vide la sélection, pour montrer le résultat.
  const [figee, setFigee] = useState<{ bookingIds: string[]; figurantIds: string[] }>({ bookingIds: [], figurantIds: [] });
  const [espacePersoResult, setEspacePersoResult] = useState<{ sent: number; failed: number; dejaCompte?: number } | null>(null);
  const [essayageDate, setEssayageDate] = useState("");
  const [essayageLieu, setEssayageLieu] = useState("");
  const [essayageResult, setEssayageResult] = useState<string | null>(null);
  const [messageMode, setMessageMode] = useState<"none" | "convocation-confirm" | "libre-compose" | "libre-confirm">(
    "none"
  );
  const [libreSubject, setLibreSubject] = useState(`Message – ${date ?? ""}`);
  const [libreMessage, setLibreMessage] = useState(DEFAULT_LIBRE_BODY);
  const [libreModeleId, setLibreModeleId] = useState<string | null>(null);
  const [libreRetirees, setLibreRetirees] = useState<string[]>([]);
  const piecesLibre = (libreModeleId ? (piecesModeles[libreModeleId] ?? []) : []).filter((p) => !libreRetirees.includes(p.id));
  const origineSite = () => (typeof window === "undefined" ? "" : window.location.origin);
  const [sendPending, setSendPending] = useState(false);
  // Message libre envoyé un par un : on montre où en est l'envoi.
  const [progressionLibre, setProgressionLibre] = useState<{ fait: number; total: number } | null>(null);
  const [sendResult, setSendResult] = useState<{ sent: number; failed: number; skipped?: number; unmarked?: number; partiels?: number } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [repliesPending, setRepliesPending] = useState(false);
  const [replies, setReplies] = useState<InboxReply[]>(initialReplies);
  const [repliesError, setRepliesError] = useState<string | null>(null);
  const [messageToggleError, setMessageToggleError] = useState<string | null>(null);
  const [lastCheckInfo, setLastCheckInfo] = useState<string | null>(null);
  const [expandedMessages, setExpandedMessages] = useState<Set<string>>(new Set());
  const [expandedRaccord, setExpandedRaccord] = useState<Set<string>>(new Set());

  function toggleRaccordExpanded(id: string) {
    setExpandedRaccord((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleMessagesExpanded(id: string) {
    setExpandedMessages((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleRepondu(messageId: string, value: boolean) {
    setMessageToggleError(null);
    startTransition(async () => {
      try {
        const result = await toggleMessageRepondu(messageId, value);
        if (result.error) { setMessageToggleError(result.error); return; }
      } catch { setMessageToggleError("Impossible de confirmer le suivi de réponse. Réessaie."); }
    });
  }

  const now = nowIso();

  const fonctions = useMemo(() => {
    const parCle = new Map<string, string>();
    for (const f of [...fonctionsProjet, ...rows.map((r) => r.fonction)]) {
      if (f && !parCle.has(f.trim().toLowerCase())) parCle.set(f.trim().toLowerCase(), f.trim());
    }
    return Array.from(parCle.values()).sort(new Intl.Collator("fr", { sensitivity: "base" }).compare);
  }, [fonctionsProjet, rows]);
  const fonctionsBesoins = useMemo(
    () => [...besoinsFonctions].sort(new Intl.Collator("fr", { sensitivity: "base" }).compare),
    [besoinsFonctions]
  );
  // Filtre : seulement les fonctions de cette journée (profils + besoins),
  // pas toutes celles du projet.
  const fonctionsJournee = useMemo(() => {
    const parCle = new Map<string, string>();
    for (const f of [...rows.map((r) => r.fonction), ...besoinsFonctions]) {
      if (f && !parCle.has(f.trim().toLowerCase())) parCle.set(f.trim().toLowerCase(), f.trim());
    }
    return Array.from(parCle.values()).sort(new Intl.Collator("fr", { sensitivity: "base" }).compare);
  }, [rows, besoinsFonctions]);
  const autresFonctions = useMemo(() => {
    const deja = new Set(besoinsFonctions.map((f) => f.trim().toLowerCase()));
    return fonctions.filter((f) => !deja.has(f.toLowerCase()));
  }, [fonctions, besoinsFonctions]);

  const cachetCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of rows) {
      if (r.cachet) counts.set(r.cachet, (counts.get(r.cachet) ?? 0) + 1);
    }
    return counts;
  }, [rows]);

  const archivedCount = rows.filter((r) => STATUTS_ARCHIVES.has(r.statut)).length;

  const activeRows = rows.filter((r) => !STATUTS_ARCHIVES.has(r.statut));
  const reponduCount = activeRows.filter((r) => r.reponse_recue).length;
  const nonRepondusCount = activeRows.filter((r) => r.convocation_envoyee && !r.reponse_recue).length;

  const rechercheSimple = simplifier(recherche.trim());
  function correspondRecherche(r: Row): boolean {
    if (!rechercheSimple) return true;
    const f = r.figurants;
    if (!f) return false;
    const texte = simplifier([f.prenom, f.nom, f.email, f.telephone].filter(Boolean).join(" "));
    const chiffres = rechercheSimple.replace(/\D/g, "");
    return (
      rechercheSimple.split(/\s+/).every((mot) => texte.includes(mot)) ||
      (chiffres.length >= 4 && (f.telephone ?? "").replace(/\D/g, "").includes(chiffres))
    );
  }
  const reponsesParFigurant = useMemo(() => grouperReponses(replies), [replies]);
  const aUneReponse = (r: Row) => !!r.figurant_id && reponsesParFigurant.has(r.figurant_id);
  const voirSeulementReponses = seulementReponses && reponsesParFigurant.size > 0;
  const filteredRows = rows.filter(
    (r) =>
      // « Voir seulement ces profils » : toutes les personnes qui ont répondu, même annulées ou hors des autres filtres.
      voirSeulementReponses ? aUneReponse(r) && !hiddenIds.has(r.id) :
      (!activeFonction || r.fonction?.trim().toLowerCase() === activeFonction.toLowerCase()) &&
      (!activeCachet || r.cachet === activeCachet) &&
      !hiddenIds.has(r.id) &&
      (showArchived || !STATUTS_ARCHIVES.has(r.statut)) &&
      (!onlyNonRepondus || (r.convocation_envoyee && !r.reponse_recue)) &&
      correspondRecherche(r)
  );
  const nbFiltresActifs = (activeFonction ? 1 : 0) + (activeCachet ? 1 : 0);

  const groups = useMemo((): Group[] => {
    const groupes = groupDims.length === 0 ? [{ label: null, rows: filteredRows }] : groupRows(filteredRows, groupDims);
    // Couples : les deux cartes restent côte à côte dans leur groupe (28/12/2026).
    return groupes.map((g) => ({ ...g, rows: rapprocherCouples(g.rows) }));
  }, [groupDims, filteredRows]);

  // Aperçu popup (bookings + échanges) — sur le même périmètre déjà filtré
  // (fonction/cachet/statut/répondu) affiché à l'écran, pas sur `rows` en
  // entier.
  const itemDeLaLigne = (r: Row): PreviewItem => ({
      id: r.figurant_id!,
      prenom: formatPrenom(r.figurants?.prenom),
      nom: r.figurants?.nom ?? "",
      ville: r.figurants?.ville ?? null,
      portraitUrl: r.portraitUrl,
      // Détail du booking de cette ligne, affiché en tête de l'aperçu.
      booking: {
        id: r.id,
        date: r.date,
        heureConvocation: r.heure_convocation,
        fonction: r.fonction,
        cachet: r.cachet,
        statut: r.statut,
        convocationEnvoyee: r.convocation_envoyee,
        convocationEnvoyeeLe: r.convocation_envoyee_le ?? null,
        reponseRecue: r.reponse_recue,
        reponseRecueLe: r.reponse_recue_le ?? null,
        reponseBooking: !!r.reponse_booking,
        notes: r.notes,
        numeroCostume: r.numeroCostume ?? null,
        essaiOk: !!r.essaiOk,
        indispoMotif: r.indispoMotif ?? null,
        autresDates: r.autresDates ?? [],
      },
  });
  const previewItems: PreviewItem[] = filteredRows.filter((r) => !!r.figurant_id).map(itemDeLaLigne);
  // Couple : aperçu du ou de la partenaire sur place — avec son booking du jour s'il ou elle est dans la journée.
  const ligneParFigurant = new Map(rows.filter((r) => r.figurant_id).map((r) => [r.figurant_id!, r]));
  const boutonPartenaire = (r: Row, centre = true) => {
    if (!r.partenaire) return null;
    const ligne = ligneParFigurant.get(r.partenaire.id);
    // Avertissement (30/12/2026) : le ou la partenaire manque dans la journée, ou y est mais ne vient plus.
    const manque = !ligne ? "Pas dans cette journée" : neVientPlus(ligne.statut) ? "Ne vient plus" : null;
    return (
      <>
        <BoutonPartenaire partenaire={ligne ? itemDeLaLigne(ligne) : r.partenaire} className={centre ? "self-center" : ""} />
        {manque && !neVientPlus(r.statut) && (
          <span className={cn("flex flex-wrap items-center gap-1.5", centre && "justify-center")}>
            <span className="rounded-full border-2 border-text bg-ink px-2 py-0.5 text-[11px] font-bold text-text">⚠️ {manque}</span>
            {!ligne && (
              <Button type="button" variant="secondary" taille="petit" disabled={pending} onClick={() => ajouterPartenaire(r.id)}>
                ＋ L&apos;ajouter
              </Button>
            )}
          </span>
        )}
        {manque && neVientPlus(r.statut) && !ligne && <span className="-mt-1 text-[11px] font-medium text-text-muted">Pas dans cette journée</span>}
      </>
    );
  };
  // Même jour, autre projet (30/12/2026) : la carte le dit. Rien pour quelqu'un qui ne vient plus ici.
  const alerteAilleurs = (r: Row, centre = true) =>
    r.ailleurs && r.ailleurs.length > 0 && !neVientPlus(r.statut) ? (
      <span className={cn("rounded-full border-2 border-text bg-ink px-2 py-0.5 text-[11px] font-bold text-text", centre && "self-center text-center")}>
        ⚠️ {phraseAilleurs(r.ailleurs)}
      </span>
    ) : null;
  // L'adresse de la fiche ne marche pas : la personne n'a rien reçu (30/12/2026).
  const alerteMail = (r: Row, centre = true) =>
    r.mailRevenu ? (
      <span className={cn("rounded-xl border-2 border-text bg-ink px-2 py-0.5 text-[11px] font-bold text-text", centre && "self-center text-center")}>
        ⚠️ {phraseMailRevenu(r.mailRevenu)}
      </span>
    ) : null;
  // Dernier échange ; la ligne « Envoyée il y a… » de la convocation ferait doublon, elle ne reste que sans lui.
  const ligneEchange = (r: Row) => (r.echange ? <DernierEchangeLigne echange={r.echange} maintenant={now} /> : null);
  // Moins de 16 ans le jour du tournage (30/12/2026) : la carte le dit, avec la date des 16 ans et l'état du dossier
  // DRIEETS sur ce projet. Rien pour qui ne vient plus.
  const aujourdhuiParis = todayInParis();
  const alerteMoins16 = (r: Row, centre = true) => {
    const texte = neVientPlus(r.statut) ? null : alerteJour(r.figurants?.date_naissance, r.date);
    return texte ? (
      <span className={cn("rounded-xl border-2 border-text bg-ink px-2 py-0.5 text-[11px] font-bold text-text", centre && "self-center text-center")}>
        ⚠️ {texte}
        <span className="block font-semibold">{phraseDossier(r.dossierMineur, aujourdhuiParis)}</span>
      </span>
    ) : null;
  };
  // Heure ou lieu changés après la convocation (31/12/2026) : la carte le dit, un clic ouvre le message qui prévient.
  const lieuDuJour = journeeLieu || rows[0]?.projets?.lieu || null;
  const changes = new Map(
    rows.flatMap((r) => {
      const c = r.figurant_id ? changementDepuisAnnonce(r, lieuDuJour, aujourdhuiParis) : null;
      return c ? [[r.id, c] as const] : [];
    })
  );
  const [aPrevenir, setAPrevenir] = useState<string[] | null>(null);
  const alerteChangement = (r: Row, centre = true) => {
    const c = changes.get(r.id);
    return c ? (
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setAPrevenir([r.id]);
        }}
        className={cn("rounded-xl border-2 border-text bg-ink px-2 py-1 text-[11px] font-bold text-text hover:bg-ink-raised-2", centre ? "self-center text-center" : "text-left")}
      >
        {phrasesChangement(c).map((l) => (
          <span key={l} className="block">
            ⚠️ {l}
          </span>
        ))}
        <span className="block underline underline-offset-2">Prévenir</span>
      </button>
    ) : null;
  };
  // En tête de liste : qui a moins de 16 ans dans ce qui est affiché, parmi celles et ceux qui viennent.
  const moins16 = moins16DansLaJournee(
    rows.map((r) => ({ nom: r.figurants ? nomComplet(r.figurants) : "Une personne", naissance: r.figurants?.date_naissance, jour: r.date, vient: !neVientPlus(r.statut), dossier: r.dossierMineur }))
  );
  // Couples de la journée : ce qui manque (bandeau en haut de la liste) et ce que la sélection permet.
  const versLigneCouple = (r: Row): LigneCouple => ({
    id: r.id,
    figurantId: r.figurant_id ?? null,
    statut: r.statut,
    nom: r.figurants ? nomComplet(r.figurants).trim() : "Une personne",
    partenaire: r.partenaire ? { id: r.partenaire.id, nom: nomComplet(r.partenaire).trim(), manuel: !!r.partenaire.manuel } : null,
  });
  const incomplets = couplesIncomplets(rows.map(versLigneCouple));
  const couplesSelection = choixCouple(rows.filter((r) => selected.has(r.id)).map(versLigneCouple));
  const [coupleErreur, setCoupleErreur] = useState("");

  function ajouterPartenaire(bookingId: string) {
    setCoupleErreur("");
    startTransition(async () => {
      const res = await ajouterPartenaireALaJournee(bookingId);
      if (res.error) setCoupleErreur(res.error);
    });
  }

  function formerCouple() {
    const deux = rows.filter((r) => selected.has(r.id) && r.figurant_id);
    if (!projetId || deux.length !== 2) return;
    setCoupleErreur("");
    startTransition(async () => {
      const res = await mettreEnCouple(projetId, deux[0].figurant_id!, deux[1].figurant_id!);
      if (res.error) setCoupleErreur(res.error);
      else setSelected(new Set());
    });
  }

  async function separerCouples() {
    if (!projetId || couplesSelection.separer.length === 0) return;
    const noms = couplesSelection.separer.map((l) => `${l.nom} et ${l.partenaire!.nom}`).join(" ; ");
    if (
      !(await confirmer({
        titre: `Séparer ${couplesSelection.separer.length > 1 ? "ces couples" : "ce couple"} : ${noms} ?`,
        detail: "Les deux personnes restent dans leurs journées, avec leur booking. Seul le lien « en couple » est enlevé ; tu peux le remettre avec « 👫 Mettre en couple ».",
        bouton: "Oui, séparer",
        reversible: true,
      }))
    )
      return;
    setCoupleErreur("");
    startTransition(async () => {
      for (const l of couplesSelection.separer) {
        const res = await separerCouple(projetId, l.figurantId!);
        if (res.error) {
          setCoupleErreur(res.error);
          return;
        }
      }
      setSelected(new Set());
    });
  }
  const previewIndexByBookingId = new Map(filteredRows.filter((r) => r.figurant_id).map((r, i) => [r.id, i]));


  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function documentHref(path: "trombis" | "fiches") {
    const params = new URLSearchParams({ projet_id: projetId ?? "", date: date ?? "" });
    for (const dim of groupDims) {
      if (DOCUMENT_SORT_DIMENSIONS.has(dim)) params.append("sort", dim);
    }
    if (selected.size > 0) params.set("booking_ids", Array.from(selected).join(","));
    return `/bookings/documents/${path}?${params.toString()}`;
  }

  function toggleAll() {
    lancerVagueCoches();
    setSelected((prev) =>
      prev.size === filteredRows.length ? new Set() : new Set(filteredRows.map((r) => r.id))
    );
  }

  function toggleGroup(groupRows: Row[]) {
    lancerVagueCoches();
    const allSelected = groupRows.every((r) => selected.has(r.id));
    setSelected((prev) => {
      const next = new Set(prev);
      for (const r of groupRows) {
        if (allSelected) next.delete(r.id);
        else next.add(r.id);
      }
      return next;
    });
  }

  function applyBulkChanges() {
    if (selected.size === 0 || pending) return;
    setBulkError(null);
    const changes: Parameters<typeof bulkUpdateBookings>[1] = {};
    if (bulkStatut) changes.statut = bulkStatut as BookingStatut;
    if (bulkFonction.trim()) changes.fonction = bulkFonction.trim();
    if (bulkCachet) changes.cachet = bulkCachet;
    if (bulkHeure) changes.heure_convocation = bulkHeure;
    if (Object.keys(changes).length === 0) return;
    const ids = Array.from(selected);
    // Les valeurs d'avant, pour « ↩︎ Annuler cette modification ».
    const avant: Record<string, ValeursBooking> = {};
    for (const r of rows) {
      if (selected.has(r.id)) avant[r.id] = { statut: r.statut, fonction: r.fonction, cachet: r.cachet, heure_convocation: r.heure_convocation };
    }
    const applique: Modification = {
      ...(changes.statut ? { statut: changes.statut } : {}),
      ...(changes.fonction ? { fonction: changes.fonction } : {}),
      ...(changes.cachet ? { cachet: changes.cachet } : {}),
      ...(changes.heure_convocation ? { heure_convocation: changes.heure_convocation } : {}),
    };
    if (changes.statut) lancerVague();
    startTransition(async () => {
      try {
        // Par paquets de 150 (limite d'une action groupée) : une grande sélection passe en plusieurs appels.
        let faits = 0;
        for (const lot of paquets(ids)) {
          const result = await bulkUpdateBookings(lot, changes);
          if (result.error) {
            setBulkError(faits > 0 ? `${result.error} (${faits} ligne${faits > 1 ? "s" : ""} déjà modifiée${faits > 1 ? "s" : ""}, le reste non.)` : result.error);
            if (faits > 0) router.refresh();
            return;
          }
          faits += lot.length;
        }
        setSelected(new Set());
        setModifierOpen(false);
        setRetourInfo(null);
        setDerniere({ applique, avant, nombre: ids.length });
        setBulkStatut("");
        setBulkFonction("");
        setBulkCachet("");
        setBulkHeure("");
        router.refresh();
      } catch {
        setBulkError("Mise à jour impossible. Réessaie lorsque la connexion est rétablie.");
      }
    });
  }

  // Défait la dernière modification en masse : chaque personne retrouve sa valeur d'avant, sauf si la ligne a été
  // retouchée entre-temps (elle garde alors sa nouvelle valeur).
  function annulerDerniere() {
    if (!derniere || pending) return;
    const actuel: Record<string, ValeursBooking> = {};
    for (const r of rows) actuel[r.id] = { statut: r.statut, fonction: r.fonction, cachet: r.cachet, heure_convocation: r.heure_convocation };
    const { lots, remis, laisses } = lotsDeRetour(derniere.applique, derniere.avant, actuel);
    startTransition(async () => {
      try {
        for (const lot of lots) {
          for (const paquet of paquets(lot.ids)) {
            const result = await bulkUpdateBookings(paquet, lot.changes as Parameters<typeof bulkUpdateBookings>[1]);
            if (result.error) {
              setRetourInfo(`⚠️ ${result.error} Une partie seulement a été remise comme avant : vérifie la liste.`);
              return;
            }
          }
        }
        setDerniere(null);
        setRetourInfo(
          `↩︎ ${remis} personne${remis > 1 ? "s" : ""} remise${remis > 1 ? "s" : ""} comme avant.` +
            (laisses > 0 ? ` ${laisses} laissée${laisses > 1 ? "s" : ""} telle${laisses > 1 ? "s" : ""} quelle${laisses > 1 ? "s" : ""} : modifiée${laisses > 1 ? "s" : ""} depuis.` : "")
        );
      } catch {
        setRetourInfo("⚠️ Retour en arrière impossible. Réessaie lorsque la connexion est rétablie.");
      }
    });
  }

  function applyBulkIndemnite(projetIndemniteId: string) {
    if (!projetIndemniteId || selected.size === 0) return;
    const ids = Array.from(selected);
    startTransition(async () => {
      for (const lot of paquets(ids)) await applyIndemniteToBookings(lot, projetIndemniteId);
      setSelected(new Set());
      setModifierOpen(false);
    });
  }

  function applyBulkMajoration(baremeMajorationId: string) {
    if (!baremeMajorationId || selected.size === 0) return;
    const ids = Array.from(selected);
    startTransition(async () => {
      for (const lot of paquets(ids)) await applyMajorationToBookings(lot, baremeMajorationId);
      setSelected(new Set());
      setModifierOpen(false);
    });
  }

  // « 📋 Copier les noms » (30/12/2026) : la sélection en « Prénom NOM », une personne par ligne, par ordre
  // alphabétique — à coller dans un mail ou un message à la production.
  async function copierNoms() {
    const noms = rows
      .filter((r) => selected.has(r.id))
      .sort((a, b) => comparerNoms(a.figurants, b.figurants))
      .map((r) => nomComplet(r.figurants).trim())
      .filter(Boolean);
    if (noms.length === 0) return;
    await copyTextToClipboard(noms.join("\n"));
    setNomsCopies(noms.length);
    window.setTimeout(() => setNomsCopies(0), 3000);
  }

  async function retirerSelection() {
    const cibles = rows.filter((r) => selected.has(r.id));
    if (cibles.length === 0) return;
    const noms = cibles
      .slice(0, 10)
      .map((r) => nomComplet(r.figurants).trim())
      .join(", ");
    const suite = cibles.length > 10 ? ` et ${cibles.length - 10} autre${cibles.length - 10 > 1 ? "s" : ""}` : "";
    if (
      !(await confirmer({
        titre: `Retirer de la journée : ${noms}${suite} ?`,
        detail: `${cibles.length > 1 ? "Leurs bookings sont supprimés" : "Son booking est supprimé"} (aucun message n'est envoyé). Pendant 30 jours, « 🗑 Corbeille » (bandeau du projet) ${cibles.length > 1 ? "les" : "le·la"} remet dans la journée.`,
        bouton: "Oui, retirer",
        // Corbeille de 30 jours : le retrait se rattrape, la fenêtre ne dit donc plus « ne peut pas être annulée ».
        reversible: true,
      }))
    )
      return;
    startTransition(async () => {
      let retires = 0;
      for (const lot of paquets(cibles.map((r) => r.id))) {
        const res = await retirerBookings(lot);
        retires += res.retires;
        if (res.error) {
          alert(res.error);
          break;
        }
      }
      if (!retires) return;
      setSelected(new Set());
      await replier(cibles.map((r) => r.id));
      router.refresh();
    });
  }

  // Lignes retirées de la journée : elles se replient avant de disparaître (on voit ce qui part).
  async function replier(ids: string[]) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setRepliees(new Set(ids));
    await new Promise((fin) => setTimeout(fin, 280));
  }

  // Met la sélection de côté : retirés de la journée, ils rejoignent la
  // Réserve du projet (page Bookings), avec leur candidature d'origine.
  async function mettreEnReserve() {
    const cibles = rows.filter((r) => selected.has(r.id));
    if (cibles.length === 0) return;
    const noms = cibles
      .slice(0, 10)
      .map((r) => nomComplet(r.figurants).trim())
      .join(", ");
    const suite = cibles.length > 10 ? ` et ${cibles.length - 10} autre${cibles.length - 10 > 1 ? "s" : ""}` : "";
    if (
      !(await confirmer({
        titre: `Mettre en réserve : ${noms}${suite} ?`,
        detail: `${cibles.length > 1 ? "Leurs bookings sont retirés de la journée" : "Son booking est retiré de la journée"} (aucun message n'est envoyé) et ${cibles.length > 1 ? "ils rejoignent" : "il rejoint"} la Réserve du projet.`,
        bouton: "Oui, mettre en réserve",
        reversible: true,
      }))
    )
      return;
    startTransition(async () => {
      let faits = 0;
      for (const lot of paquets(cibles.map((r) => r.id))) {
        const res = await mettreBookingsEnReserve(lot);
        if (res.error) {
          alert(res.error);
          if (faits > 0) router.refresh();
          return;
        }
        faits += lot.length;
      }
      setSelected(new Set());
      // Leurs photos s'envolent vers l'onglet « Réserve » du classeur.
      lancerEnvolVers(
        ['[data-cible-envol="reserve"]', 'nav[aria-label="Sections"] a[href^="/bookings"]'],
        cibles.map((r) => r.figurant_id ?? ""),
        faits
      );
      await replier(cibles.map((r) => r.id));
      router.refresh();
    });
  }

  function hideSelection() {
    const ids = [...selected];
    setSelected(new Set());
    void replier(ids).then(() => setHiddenIds((prev) => new Set([...prev, ...ids])));
  }

  function sendEspacePerso() {
    if (!projetId || selectedWithEmail.length === 0) return;
    setEspacePersoResult(null);
    startTransition(async () => {
      const result = await sendEspacePersoLinkBulk(
        selectedWithEmail.map((r) => r.figurant_id!),
        projetId
      );
      if (result.error) {
        setEspacePersoResult({ sent: 0, failed: selectedWithEmail.length });
        return;
      }
      setEspacePersoResult({ sent: result.sent ?? 0, failed: result.failed ?? 0, dejaCompte: result.dejaCompte ?? 0 });
      if (!result.failed) {
        setSelected(new Set());
        setEspacePersoOpen(false);
      }
    });
  }

  function sendToEssayage() {
    if (!projetId || !essayageDate || selected.size === 0) return;
    const figurantIds = rows
      .filter((r) => selected.has(r.id) && r.figurant_id)
      .map((r) => r.figurant_id!);
    setEssayageResult(null);
    startTransition(async () => {
      const result = await sendFigurantsToEssayage(figurantIds, projetId, essayageDate, essayageLieu.trim() || null);
      if (result.error) {
        setEssayageResult(result.error);
        return;
      }
      setEssayageResult(
        `${result.added} envoyé(s)${result.skipped ? `, ${result.skipped} déjà présent(s)` : ""}.`
      );
      // Leurs photos s'envolent vers l'onglet « Essayages ».
      lancerEnvolVers(['[data-cible-envol="essayages"]', 'nav[aria-label="Sections"] a[href^="/essayages"]'], figurantIds, result.added ?? 0);
      setSelected(new Set());
    });
  }

  // Après « 📱 Relever les textos » : les bulles et l'historique reprennent ce qui vient d'arriver.
  async function relireReponses() {
    if (!projetId || !date) return;
    const liste = await lireReponsesJournee(projetId, date);
    if (liste) setReplies(liste);
    router.refresh();
  }

  function checkReplies() {
    setRepliesPending(true);
    setRepliesError(null);
    startTransition(async () => {
      const result = await checkEmailReplies(projetId, date);
      setRepliesPending(false);
      if (result.error) {
        setRepliesError(result.error);
        return;
      }
      setReplies(result.replies);
      setLastCheckInfo(
        result.matched.length > 0
          ? `${result.matched.length} nouvelle${result.matched.length > 1 ? "s" : ""} réponse${result.matched.length > 1 ? "s" : ""}${
              result.unmatchedCount > 0 ? ` (${result.unmatchedCount} email(s) d'expéditeur inconnu ignoré(s))` : ""
            }.`
          : "Aucune nouvelle réponse."
      );
      if (result.matched.length > 0) router.refresh();
    });
  }

  // Personnes dans l'ordre où leurs cartes sont affichées (pour passer de l'une à la suivante).
  function ordreDesPersonnes() {
    return groups.flatMap((g) => g.rows.map((r) => r.figurant_id)).filter((id): id is string => !!id);
  }

  // Ouvre la fenêtre de la personne après `apres` (ou de la première), ou la ferme s'il ne reste personne.
  function ouvrirReponses(apres: string | null, restantes: Set<string> = new Set(reponsesParFigurant.keys())) {
    setErreurReponse(null);
    setReponsesDe(personneSuivante(ordreDesPersonnes(), restantes, apres));
  }

  // « ✓ Traité » : les réponses de cette personne sortent de la liste (sa bulle disparaît), puis personne suivante.
  function marquerTraite(figurantId: string) {
    const siennes = reponsesParFigurant.get(figurantId) ?? [];
    const ids = new Set(siennes.map((x) => x.messageId));
    const avant = replies;
    const restantes = new Set(reponsesParFigurant.keys());
    restantes.delete(figurantId);
    setReplies((liste) => liste.filter((x) => !ids.has(x.messageId)));
    ouvrirReponses(figurantId, restantes);
    startTransition(async () => {
      const res = await clearUnreviewedReplies([...ids]);
      if (res?.error) {
        setReplies(avant);
        setReponsesDe(figurantId);
        setErreurReponse(res.error);
      }
    });
  }

  async function clearReplies() {
    if (!(await confirmer({ titre: "Marquer toutes les réponses comme traitées ?", detail: "Les bulles disparaissent. Les messages restent dans l'historique de chaque profil.", bouton: "Oui, tout marquer traité", reversible: true }))) return;
    const ids = replies.map((r) => r.messageId);
    const avant = replies;
    setReplies([]);
    setLastCheckInfo(null);
    startTransition(async () => {
      const res = await clearUnreviewedReplies(ids);
      if (res?.error) {
        setReplies(avant);
        alert(res.error);
      }
    });
  }

  const selectedRows = rows.filter((r) => selected.has(r.id));
  function ouvrirOutil(outil: "essayage" | "casting" | "changeDate" | "addDates" | "dispos" | "decaler") {
    setFigee({
      bookingIds: selectedRows.map((r) => r.id),
      figurantIds: selectedRows.map((r) => r.figurant_id).filter((id): id is string => !!id),
    });
    setEssayageOpen(outil === "essayage");
    setCastingOpen(outil === "casting");
    setChangeDateOpen(outil === "changeDate");
    setAddDatesOpen(outil === "addDates");
    setDisposOpen(outil === "dispos");
    setDecalerOpen(outil === "decaler");
    if (outil === "essayage") setEssayageResult(null);
  }

  const selectedWithEmail = selectedRows.filter((r) => r.figurants?.email && r.figurant_id);
  const selectedWithoutEmail = selectedRows.length - selectedWithEmail.length;
  // La convocation ne repart pas toute seule à quelqu'un qui l'a déjà
  // reçue — il faut d'abord réinitialiser explicitement son envoi.
  const convocationAEnvoyer = selectedWithEmail.filter((r) => !r.convocation_envoyee);
  const convocationDejaEnvoyee = selectedWithEmail.filter((r) => r.convocation_envoyee);
  // Avant d'envoyer (30/12/2026) : ce qui manque dans la sélection, avec les noms.
  const mailsRevenus = selectedRows.filter((r) => r.mailRevenu && !r.convocation_envoyee).map((r) => (r.figurants ? nomComplet(r.figurants).trim() : "Une personne"));
  const verifConvocation = verifierConvocations(
    selectedRows.map((r) => ({
      nom: r.figurants ? nomComplet(r.figurants).trim() : "Une personne",
      heure: r.heure_convocation,
      email: r.figurant_id ? r.figurants?.email : null,
      statut: r.statut,
      dejaEnvoyee: !!r.convocation_envoyee,
    }))
  );

  // Moins de 16 ans le jour dit, parmi celles et ceux à qui la convocation partirait.
  const moins16Convoques = selectedRows
    .filter((r) => !r.convocation_envoyee && !neVientPlus(r.statut) && moinsDe16Le(r.figurants?.date_naissance, r.date))
    .map((r) => `${r.figurants ? nomComplet(r.figurants).trim() : "Une personne"} (${phraseDossier(r.dossierMineur, aujourdhuiParis)})`);

  function convocationFor(r: Row) {
    return buildConvocationMailto({
      figurantPrenom: r.figurants!.prenom,
      figurantEmail: r.figurants!.email!,
      date: r.date,
      heureConvocation: r.heure_convocation,
      fonction: r.fonction,
      lieu: journeeLieu || r.projets?.lieu || null,
      projetNom: r.projets?.nom ?? "",
      confidentiel: r.projets?.confidentiel ?? false,
      nomCode: r.projets?.nom_code ?? null,
      signature: r.projets?.signature ?? null,
      covoiturageInfo: covoiturageReminderLine(r, rows),
      numeroCostume: r.numeroCostume ?? null,
      convocationSettings,
    });
  }

  function openConvocationConfirm() {
    if (selected.size === 0) return;
    setSendResult(null);
    setMessageMode("convocation-confirm");
  }

  function openLibreCompose() {
    if (selected.size === 0) return;
    setSendResult(null);
    setLibreSubject(`Message – ${date ?? ""}`);
    setLibreMessage(DEFAULT_LIBRE_BODY);
    setMessageMode("libre-compose");
    // Reprend le dernier message libre envoyé (sur tous les appareils).
    lireDernierMessage("journee-libre").then((dernier) => {
      if (!dernier) return;
      if (dernier.sujet) setLibreSubject(dernier.sujet);
      setLibreMessage(dernier.corps);
    });
  }

  function applyLibreTemplate(template?: MessageTemplate) {
    setLibreModeleId(template?.id ?? null);
    setLibreRetirees([]);
    setLibreSubject(template ? template.sujet : `Message – ${date ?? ""}`);
    setLibreMessage(template ? template.corps : DEFAULT_LIBRE_BODY);
  }

  function cancelMessageComposer() {
    setMessageMode("none");
    setSendResult(null);
  }

  function confirmSendConvocation() {
    if (convocationAEnvoyer.length === 0) return;
    setSendPending(true);
    setSendResult(null);
    startTransition(async () => {
      const result = await sendBulkConvocations(
        convocationAEnvoyer.map((r) => {
          const { subject, body } = convocationFor(r);
          return { bookingId: r.id, figurantId: r.figurant_id!, email: r.figurants!.email!, corps: body, subject };
        }),
        projetId
      );
      setSendPending(false);
      setSendResult(result);
      // Un avion décolle de la carte de chaque personne convoquée.
      if (result.sent > 0) lancerAvions(convocationAEnvoyer.map((r) => r.figurant_id ?? ""), document.activeElement);
      if (result.failed === 0 && !result.unmarked && !result.partiels) {
        setSelected(new Set());
        setMessageMode("none");
      }
      router.refresh();
    });
  }

  function reinitialiserConvocation(ids: string[]) {
    if (ids.length === 0) return;
    setResetConvocationError(null);
    startTransition(async () => {
      for (const lot of paquets(ids)) {
        const result = await resetConvocationEnvoyee(lot);
        if (result.error) { setResetConvocationError(result.error); router.refresh(); return; }
      }
    });
  }

  function confirmSendLibre() {
    if (selectedWithEmail.length === 0 || !libreMessage.trim()) return;
    setSendPending(true);
    setSendResult(null);
    startTransition(async () => {
      let sent = 0;
      let failed = 0;
      setProgressionLibre({ fait: 0, total: selectedWithEmail.length });
      for (const r of selectedWithEmail) {
        const tokens = rowTokens(r, journeeLieu);
        const subject = substituteTokens(libreSubject, tokens);
        const body = substituteTokens(libreMessage, tokens);
        const result = await recordBookingMessage(r.figurant_id!, body, r.figurants!.email, subject, projetId, r.id, piecesLibre.map((p) => p.id));
        if (result?.error) failed += 1;
        else sent += 1;
        setProgressionLibre({ fait: sent + failed, total: selectedWithEmail.length });
      }
      setProgressionLibre(null);
      setSendPending(false);
      setSendResult({ sent, failed });
      if (sent > 0) lancerLettre(null, false);
      if (sent > 0) lancerAvions(selectedWithEmail.map((r) => r.figurant_id ?? ""), document.activeElement);
      if (sent > 0) enregistrerDernierMessage("journee-libre", libreSubject, libreMessage);
      if (failed === 0) {
        setSelected(new Set());
        setMessageMode("none");
      }
      router.refresh();
    });
  }

  async function copyConvocationText(r: Row) {
    if (!r.figurants) return;
    const text = buildConvocationMailto({
      figurantPrenom: r.figurants.prenom,
      figurantEmail: r.figurants.email ?? "convocation@booking-extras.local",
      date: r.date,
      heureConvocation: r.heure_convocation,
      fonction: r.fonction,
      lieu: journeeLieu || r.projets?.lieu || null,
      projetNom: r.projets?.nom ?? "",
      confidentiel: r.projets?.confidentiel ?? false,
      nomCode: r.projets?.nom_code ?? null,
      signature: r.projets?.signature ?? null,
      covoiturageInfo: covoiturageReminderLine(r, rows),
      numeroCostume: r.numeroCostume ?? null,
      convocationSettings,
    }).body;
    await copyTextToClipboard(text);
    setCopiedId(r.id);
    setTimeout(() => setCopiedId((id) => (id === r.id ? null : id)), 1500);
  }

  function updateRow(id: string, changes: RowChanges) {
    setRowError(null);
    startTransition(async () => {
      // Pas de rechargement ensuite : l'enregistrement fait déjà relire la page (revalidatePath) — la relire une
      // seconde fois doublait le travail du serveur à chaque clic (vitesse, 12/12/2026).
      const result = await bulkUpdateBookings([id], changes);
      if (result.error) setRowError({ id, message: result.error });
    });
  }

  function renderMessageHistory(r: Row) {
    const msgs = messagesByFigurant[r.figurant_id ?? ""] ?? [];
    if (msgs.length === 0) return null;
    const expanded = expandedMessages.has(r.id);
    // La couleur ne bouge que pour la convocation (reponse_recue) — les
    // autres messages restent visibles mais neutres, pas de code couleur.
    return (
      <div className="flex flex-col gap-1">
        <button
          type="button"
          onClick={() => toggleMessagesExpanded(r.id)}
          className={cn(
            "w-fit rounded-full border px-2 py-0.5 text-left text-[11px] font-semibold",
            r.reponse_recue ? "border-turquoise text-turquoise" : "border-border-strong text-coral hover:border-coral"
          )}
        >
          {expanded ? "Masquer les messages" : `${msgs.length} message${msgs.length > 1 ? "s" : ""} ▾`}
        </button>
        {expanded && (
          <div className="flex flex-col gap-1.5 rounded-lg border border-border bg-ink p-1.5">
            {msgs.map((m) =>
              m.sender === "figurant" ? (
                <div key={m.id} className="rounded-md border-l-2 border-turquoise bg-turquoise/10 px-1.5 py-1 text-[10px]">
                  <div className="font-medium text-turquoise">Eux · {formatMessageDateTime(m.created_at)}</div>
                  <p className="mt-0.5 whitespace-pre-wrap text-text">{m.corps}</p>
                </div>
              ) : (
                <label key={m.id} className="flex items-start gap-1.5 text-[10px]">
                  <input
                    type="checkbox"
                    checked={m.repondu}
                    disabled={pending}
                    onChange={(e) => toggleRepondu(m.id, e.target.checked)}
                    className="mt-0.5 h-3 w-3 shrink-0 rounded border-border accent-yellow"
                    title="A répondu à ce message"
                  />
                  <span className="flex-1">
                    <span className="font-medium text-text-muted">
                      {FIGURANT_MESSAGE_CATEGORIES.find((c) => c.value === m.categorie)?.label ?? m.categorie}
                    </span>
                    {" · "}
                    {formatMessageDateTime(m.created_at)}
                    {m.auteur && <> · par {m.auteur}</>}
                    {m.sujet && <> — « {m.sujet} »</>}
                  </span>
                </label>
              )
            )}
          </div>
        )}
      </div>
    );
  }

  function renderRow(r: Row) {
    const rowDelai = convocationDelai(r, now);
    const tone = statutRowClasses(r.statut);
    return (
      <tr
        key={r.id}
        data-envol={r.figurant_id}
        className={cn(
          "border-b-2 border-l-4 border-border last:border-b-0 hover:bg-ink-raised-2",
          tone.rowBorderL,
          tone.rowBg,
          r.reponse_recue && "bg-yellow-fluo/30 border-l-yellow-fluo",
          repliees.has(r.id) ? "ligne-repli" : arrives.has(r.id) && "ligne-arrivee"
        )}
      >
        <td className="px-4 py-4 align-middle">
          <input
            type="checkbox"
            checked={selected.has(r.id)}
            onChange={() => toggle(r.id)}
            className="h-4 w-4 rounded border-border accent-coral"
          />
        </td>
        <td className="px-4 py-4 align-middle">
          <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-full bg-ink-raised-2">
            {r.portraitUrl && (() => {
              const gallery = toGalleryPhotos(r.photos);
              return (
                <ZoomableImage
                  src={r.portraitUrl}
                  imgClassName="rounded-full object-cover"
                  gallery={gallery}
                  index={galleryIndexOfUrl(gallery, r.portraitUrl)}
                />
              );
            })()}
          </div>
        </td>
        <td className="px-6 py-4 align-middle">
          <Link href={`/bookings/${r.id}`} className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium hover:text-coral">
            <span className="min-w-0 max-w-full truncate">
              {r.figurants ? nomComplet(r.figurants) : "—"}
            </span>
            <BadgeMesBooking mes={r.mes} />
            {r.raccord && <RaccordBadge expanded={expandedRaccord.has(r.id)} onToggle={() => toggleRaccordExpanded(r.id)} />}
            {r.reponse_recue && (
              <Badge tone="yellow" title="A répondu à la convocation (BIEN REÇU)">
                ✓ Répondu convocation
              </Badge>
            )}
            {r.essaiOk && <Badge tone="turquoise">Essai OK</Badge>}
            {r.numeroCostume && <Badge tone="coral">Costume {r.numeroCostume}</Badge>}
            {r.indispoMotif !== undefined && (
              <Badge tone="danger" title={r.indispoMotif ? `Indisponible déclaré·e : ${r.indispoMotif}` : "Indisponible déclaré·e"}>
                ⚠ Indispo
              </Badge>
            )}
            {(r.indemnites ?? []).map((ind) => (
              <Badge key={ind.id} tone="yellow" title={`${ind.montant.toFixed(2)} €`}>
                {ind.label}
              </Badge>
            ))}
            {(r.majorations ?? []).map((m) => (
              <Badge key={m.id} tone="turquoise" title={formatMajorationValeur(m)}>
                {m.label}
              </Badge>
            ))}
          </Link>
          {r.partenaire && <div className="mt-1 flex flex-col items-start gap-1">{boutonPartenaire(r, false)}</div>}
          {alerteMail(r, false) && <div className="mt-1">{alerteMail(r, false)}</div>}
          {alerteAilleurs(r, false) && <div className="mt-1">{alerteAilleurs(r, false)}</div>}
          {changes.has(r.id) && <div className="mt-1">{alerteChangement(r, false)}</div>}
          {alerteMoins16(r, false) && <div className="mt-1">{alerteMoins16(r, false)}</div>}
          {bulleDe(r, true)}
          {r.candidatureId && (
            <div className="mt-1">
              <LienCandidature id={r.candidatureId} />
            </div>
          )}
          <div className="truncate text-xs text-text-muted">{ageEtVille(r)}</div>
          <TempsTravailMineur compact className="mt-1" naissance={r.figurants?.date_naissance} date={r.date} />
          {ligneEchange(r)}
          {rowDelai && !(rowDelai.muted && r.echange) && (
            <div className={cn("text-[10px]", rowDelai.muted ? "text-yellow" : "text-turquoise")}>{rowDelai.text}</div>
          )}
          <div className="flex items-center gap-1">
            <ContactIcons telephone={r.figurants?.telephone} email={r.figurants?.email} variant="inline" />
            {previewIndexByBookingId.has(r.id) && (
              <PreviewButton items={previewItems} index={previewIndexByBookingId.get(r.id)!} />
            )}
            {projetId && r.figurant_id && (
              <PhotosTrombiPicker
                projetId={projetId}
                figurantId={r.figurant_id}
                nom={r.figurants ? nomComplet(r.figurants) : ""}
                compact
              />
            )}
          </div>
          {expandedRaccord.has(r.id) && <RaccordDatesList dates={r.autresDates ?? []} />}
        </td>
        <td className="px-6 py-4 align-middle">
          <input
            type="time"
            defaultValue={r.heure_convocation ? r.heure_convocation.slice(0, 5) : ""}
            disabled={pending}
            className={fieldClass}
            onBlur={(e) => {
              const value = e.target.value || null;
              if (value !== r.heure_convocation) updateRow(r.id, { heure_convocation: value });
            }}
          />
        </td>
        <td className="px-6 py-4 align-middle">
          <FonctionSelect
            value={r.fonction}
            besoins={fonctionsBesoins}
            autres={autresFonctions}
            disabled={pending}
            className={fieldClass}
            onChange={(fonction) => updateRow(r.id, { fonction })}
          />
        </td>
        <td className="px-6 py-4 align-middle">
          <SelectMenu
            value={r.cachet ?? ""}
            disabled={pending}
            className={fieldClass}
            onChange={(e) => updateRow(r.id, { cachet: e.target.value || null })}
          >
            <option value=""></option>
            {CACHETS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </SelectMenu>
        </td>
        <td className="px-6 py-4 align-middle">
          <MenuStatut
            value={r.statut}
            options={STATUTS}
            disabled={pending}
            onChange={(statut) => updateRow(r.id, { statut })}
            label={`Statut de ${r.figurants ? nomComplet(r.figurants) : "ce profil"}`}
          />
          {rowError?.id === r.id && <p className="mt-1 text-xs text-danger">{rowError.message}</p>}
        </td>
        <td className="px-6 py-4 align-middle">
          <div className="flex flex-col gap-2">
            <label
              className={cn(
                "flex w-fit items-center gap-1.5 text-xs font-medium",
                r.reponse_recue ? "text-yellow" : "text-text"
              )}
            >
              <input
                type="checkbox"
                checked={r.reponse_recue}
                disabled={pending}
                onChange={(e) => updateRow(r.id, { reponse_recue: e.target.checked })}
                className="h-4 w-4 rounded border-border accent-yellow"
              />
              Répondu convocation
            </label>
            <label
              title="A accepté la proposition de booking : passe en CONFIRMÉ"
              className={cn(
                "flex w-fit items-center gap-1.5 text-xs font-medium",
                r.reponse_booking ? "text-turquoise" : "text-text"
              )}
            >
              <input
                type="checkbox"
                checked={!!r.reponse_booking}
                disabled={pending}
                onChange={(e) => updateRow(r.id, { reponse_booking: e.target.checked })}
                className="h-4 w-4 rounded border-border accent-turquoise"
              />
              Répondu booking
            </label>
            <NotesBooking r={r} disabled={pending} onSave={(notes) => updateRow(r.id, { notes })} />
            {r.figurants && (
              <button
                type="button"
                onClick={() => copyConvocationText(r)}
                className="w-fit rounded-full border border-border-strong px-2 py-0.5 text-[10px] font-medium text-text hover:border-coral/60 hover:text-text"
              >
                <LibelleEnvoi etat={copiedId === r.id ? "envoye" : "pret"} envoye="Copié">Copier (SMS)</LibelleEnvoi>
              </button>
            )}
            {renderMessageHistory(r)}
          </div>
        </td>
      </tr>
    );
  }

  function bulleDe(r: Row, enLigne = false) {
    const reponses = r.figurant_id ? reponsesParFigurant.get(r.figurant_id) : undefined;
    if (!reponses) return null;
    return (
      <BulleReponses
        nom={r.figurants ? nomComplet(r.figurants) : "ce profil"}
        reponses={reponses}
        enLigne={enLigne}
        onOuvrir={() => {
          setErreurReponse(null);
          setReponsesDe(r.figurant_id ?? null);
        }}
      />
    );
  }

  // La bulle se pose au-dessus de la carte, pointe vers elle.
  function renderTrombiCard(r: Row) {
    if (styleCartes === "visages") return carteVisage(r);
    const carte = styleCartes === "portrait" ? cartePortrait(r) : carteTrombi(r);
    const bulle = bulleDe(r);
    if (!bulle) return carte;
    return (
      <div key={r.id} className="flex flex-col gap-2.5">
        {bulle}
        {carte}
      </div>
    );
  }

  // Ce qui s'ouvre sous « ✏️ Modifier, notes, messages… » : le même bloc pour les cartes actuelles et les cartes Portrait.
  function detailsCarte(r: Row) {
    return (
        <div className="flex w-full flex-col items-center gap-2 border-t border-border pt-2">
          {projetId && r.figurant_id && (
            // La carte entière est un lien : le choix des photos ne doit pas
            // ouvrir le booking.
            <span
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
            >
              <PhotosTrombiPicker
                projetId={projetId}
                figurantId={r.figurant_id}
                nom={r.figurants ? nomComplet(r.figurants) : ""}
                compact
              />
            </span>
          )}
          {r.candidatureId && <LienCandidature id={r.candidatureId} />}
          {expandedRaccord.has(r.id) && <RaccordDatesList dates={r.autresDates ?? []} />}
          <ContactIcons telephone={r.figurants?.telephone} email={r.figurants?.email} />
          <FonctionSelect
            value={r.fonction}
            besoins={fonctionsBesoins}
            autres={autresFonctions}
            disabled={pending}
            className={cn(fieldClass, "text-center")}
            onChange={(fonction) => updateRow(r.id, { fonction })}
          />
          <SelectMenu
            value={r.cachet ?? ""}
            disabled={pending}
            className={cn(fieldClass, "text-center")}
            onChange={(e) => updateRow(r.id, { cachet: e.target.value || null })}
          >
            <option value="">Cachet...</option>
            {CACHETS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </SelectMenu>
          <input
            type="time"
            defaultValue={r.heure_convocation ? r.heure_convocation.slice(0, 5) : ""}
            disabled={pending}
            className={cn(fieldClass, "text-center")}
            onBlur={(e) => {
              const value = e.target.value || null;
              if (value !== r.heure_convocation) updateRow(r.id, { heure_convocation: value });
            }}
          />
          <NotesBooking r={r} disabled={pending} onSave={(notes) => updateRow(r.id, { notes })} />
          {r.figurants && (
            <button
              type="button"
              onClick={() => copyConvocationText(r)}
              className="w-full truncate rounded-full border border-border-strong px-1.5 py-0.5 text-[10px] font-medium text-text hover:border-coral/60 hover:text-text"
            >
              <LibelleEnvoi etat={copiedId === r.id ? "envoye" : "pret"} envoye="Copié">Copier (SMS)</LibelleEnvoi>
            </button>
          )}
          {renderMessageHistory(r)}
        </div>
    );
  }

  // ── Deux autres styles de cartes pour la vue Trombinoscope (30/12/2026) ──
  const libelleStatut = (r: Row) => STATUTS.find((x) => x.value === r.statut)?.label ?? r.statut;
  const ligneFonction = (r: Row) => [r.heure_convocation?.slice(0, 5), r.fonction, r.cachet].filter(Boolean).join(" · ");
  const classesCarte = (r: Row) =>
    cn(
      "carte-survol relative flex h-full flex-col overflow-hidden border-2 bg-ink-raised transition-colors hover:border-text",
      repliees.has(r.id) ? "ligne-repli" : arrives.has(r.id) && "ligne-arrivee",
      selected.has(r.id) ? "border-text ring-2 ring-text" : "border-border"
    );
  const caseReponse = (r: Row, champ: "reponse_booking" | "reponse_recue", libelle: string, titre: string) => {
    const coche = champ === "reponse_booking" ? !!r.reponse_booking : r.reponse_recue;
    return (
      <label
        title={titre}
        className={cn(
          "flex flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full border-2 px-1.5 py-1 text-xs font-semibold",
          coche ? "border-text bg-text text-ink" : "border-border-strong bg-ink text-text hover:border-text"
        )}
      >
        <input
          type="checkbox"
          checked={coche}
          disabled={pending}
          onChange={(e) => updateRow(r.id, champ === "reponse_booking" ? { reponse_booking: e.target.checked } : { reponse_recue: e.target.checked })}
          className="h-3.5 w-3.5 rounded border-border accent-coral"
        />
        {libelle}
      </label>
    );
  };

  // Portrait : la photo en grand (format portrait, bord à bord), le statut toujours au même endroit, les cases de réponse en bas.
  function cartePortrait(r: Row) {
    const ouverte = cartesDetaillees || cartesOuvertes.has(r.id);
    const nom = r.figurants ? nomComplet(r.figurants) : "—";
    return (
      <div key={r.id} data-envol={r.figurant_id} className={cn(classesCarte(r), "rounded-2xl")}>
        <input
          type="checkbox"
          checked={selected.has(r.id)}
          onChange={() => toggle(r.id)}
          aria-label={`Sélectionner ${nom}`}
          className="absolute left-2.5 top-2.5 z-10 h-5 w-5 rounded border-border accent-coral"
        />
        {previewIndexByBookingId.has(r.id) && (
          <PreviewButton
            items={previewItems}
            index={previewIndexByBookingId.get(r.id)!}
            className="absolute right-2.5 top-2.5 z-10 flex h-7 w-7 max-sm:h-9 max-sm:w-9 items-center justify-center rounded-full bg-ink/90 text-sm hover:bg-ink"
          />
        )}
        <div className="relative aspect-[3/4] w-full bg-ink-raised-2">
          <Link href={`/bookings/${r.id}`} aria-label={`Ouvrir le booking de ${nom}`} className="absolute inset-0">
            {r.portraitUrl ? (
              <Image src={r.portraitUrl} alt="" fill sizes="(min-width: 1024px) 20vw, (min-width: 768px) 25vw, 50vw" className="object-cover" />
            ) : (
              <span className="flex h-full items-center justify-center text-xs font-medium text-text-muted">Pas de photo</span>
            )}
          </Link>
          {r.portraitUrl && (() => {
            const gallery = toGalleryPhotos(r.photos);
            return <ZoomButton src={r.portraitUrl!} gallery={gallery} index={galleryIndexOfUrl(gallery, r.portraitUrl)} />;
          })()}
          {r.heure_convocation && (
            <span className="absolute bottom-2 right-2 rounded-full bg-ink px-2.5 py-0.5 text-sm font-bold text-text shadow">
              {r.heure_convocation.slice(0, 5)}
            </span>
          )}
          {r.raccord && (
            <span className="absolute right-2 top-11 z-10">
              <RaccordBadge expanded={expandedRaccord.has(r.id)} onToggle={() => toggleRaccordExpanded(r.id)} />
            </span>
          )}
        </div>
        <div className="flex flex-1 flex-col gap-2 p-3">
          <MenuStatut
            value={r.statut}
            options={STATUTS}
            disabled={pending}
            onChange={(statut) => updateRow(r.id, { statut })}
            label={`Statut de ${nom}`}
          />
          <div>
            <Link href={`/bookings/${r.id}`} className="block text-base font-bold leading-tight text-text hover:underline">
              {nom}
            </Link>
            {ageEtVille(r) && <p className="text-xs text-text-muted">{ageEtVille(r)}</p>}
          </div>
          <p className="text-sm font-semibold text-text">
            {[r.fonction, r.cachet].filter(Boolean).join(" · ") || <span className="font-medium text-text-muted">Fonction à préciser</span>}
            {!r.heure_convocation && <span className="font-medium text-text-muted"> · heure à préciser</span>}
          </p>
          <div className="flex flex-col items-start gap-1.5 empty:hidden">
            <BadgeMesBooking mes={r.mes} />
            {boutonPartenaire(r, false)}
            {alerteMail(r, false)}
            {alerteAilleurs(r, false)}
            {alerteChangement(r, false)}
            {alerteMoins16(r, false)}
            <TempsTravailMineur compact naissance={r.figurants?.date_naissance} date={r.date} />
            {r.essaiOk && <Badge tone="turquoise">Essai OK</Badge>}
            {r.indispoMotif !== undefined && (
              <Badge tone="danger" title={r.indispoMotif ? `Indisponible déclaré·e : ${r.indispoMotif}` : "Indisponible déclaré·e"}>
                ⚠ Indispo
              </Badge>
            )}
            {(r.indemnites ?? []).map((ind) => (
              <Badge key={ind.id} tone="yellow" title={`${ind.montant.toFixed(2)} €`}>
                {ind.label}
              </Badge>
            ))}
            {(r.majorations ?? []).map((m) => (
              <Badge key={m.id} tone="turquoise" title={formatMajorationValeur(m)}>
                {m.label}
              </Badge>
            ))}
          </div>
          {ligneEchange(r)}
          {r.notes && !ouverte && <p className="line-clamp-2 text-xs text-text-muted">📝 {r.notes}</p>}
          <div className="mt-auto flex flex-col gap-2 pt-1">
            <div className="flex gap-1.5">
              {caseReponse(r, "reponse_booking", "Booking", "A accepté la proposition de booking : passe en CONFIRMÉ")}
              {caseReponse(r, "reponse_recue", "Convoc", "A répondu à la convocation (BIEN REÇU)")}
            </div>
            <button
              type="button"
              aria-expanded={ouverte}
              onClick={() =>
                setCartesOuvertes((prev) => {
                  const n = new Set(prev);
                  if (n.has(r.id)) n.delete(r.id);
                  else n.add(r.id);
                  return n;
                })
              }
              disabled={cartesDetaillees}
              className="w-full rounded-full border border-border-strong px-2 py-1 text-xs font-semibold text-text hover:border-text disabled:hidden"
            >
              {ouverte ? "▲ Moins" : "✏️ Modifier, notes, messages…"}
            </button>
          </div>
          {ouverte && detailsCarte(r)}
        </div>
      </div>
    );
  }

  // Visages : le mur de la journée, tout le monde sur un écran. Photo, nom, heure et fonction, statut écrit en toutes lettres.
  function carteVisage(r: Row) {
    const tone = statutRowClasses(r.statut);
    const nom = r.figurants ? nomComplet(r.figurants) : "—";
    const partenaire = r.partenaire ? ligneParFigurant.get(r.partenaire.id) : undefined;
    const coupleIncomplet = !!r.partenaire && !neVientPlus(r.statut) && (!partenaire || neVientPlus(partenaire.statut));
    const reperes = [
      r.reponse_recue && { cle: "recu", texte: "✓ Bien reçu", titre: "A répondu à la convocation" },
      r.partenaire && {
        cle: "couple",
        texte: coupleIncomplet ? "⚠️ 👫 seul·e" : "👫 couple",
        titre: coupleIncomplet ? `En couple avec ${nomComplet(r.partenaire)}, qui n'est pas dans cette journée` : `En couple avec ${nomComplet(r.partenaire)}`,
      },
      r.mailRevenu && { cle: "mail", texte: "⚠️ mail revenu", titre: phraseMailRevenu(r.mailRevenu) },
      r.ailleurs && r.ailleurs.length > 0 && !neVientPlus(r.statut) && { cle: "ailleurs", texte: "⚠️ ailleurs", titre: phraseAilleurs(r.ailleurs) },
      changes.has(r.id) && { cle: "change", texte: "⚠️ a changé", titre: `${phrasesChangement(changes.get(r.id)!).join(" · ")} : pas encore prévenu·e` },
      r.indispoMotif !== undefined && { cle: "indispo", texte: "⚠ indispo", titre: "Indisponible déclaré·e" },
      !neVientPlus(r.statut) && alerteJour(r.figurants?.date_naissance, r.date) && { cle: "moins16", texte: "⚠️ −16 ans", titre: alerteJour(r.figurants?.date_naissance, r.date)! },
      bulleDe(r) && { cle: "reponse", texte: "💬 a écrit", titre: "A écrit une réponse : passe en cartes Portrait pour la lire" },
    ].filter((x): x is { cle: string; texte: string; titre: string } => !!x);
    return (
      <div key={r.id} data-envol={r.figurant_id} className={cn(classesCarte(r), "rounded-xl")}>
        <input
          type="checkbox"
          checked={selected.has(r.id)}
          onChange={() => toggle(r.id)}
          aria-label={`Sélectionner ${nom}`}
          className="absolute left-1.5 top-1.5 z-10 h-5 w-5 rounded border-border accent-coral"
        />
        <div className="relative aspect-[3/4] w-full bg-ink-raised-2">
          <Link href={`/bookings/${r.id}`} aria-label={`Ouvrir le booking de ${nom}`} className="absolute inset-0">
            {r.portraitUrl ? (
              <Image src={r.portraitUrl} alt="" fill sizes="(min-width: 1024px) 12vw, (min-width: 640px) 20vw, 33vw" className="object-cover" />
            ) : (
              <span className="flex h-full items-center justify-center text-[11px] font-medium text-text-muted">Pas de photo</span>
            )}
          </Link>
          {r.portraitUrl && (() => {
            const gallery = toGalleryPhotos(r.photos);
            return <ZoomButton src={r.portraitUrl!} gallery={gallery} index={galleryIndexOfUrl(gallery, r.portraitUrl)} />;
          })()}
        </div>
        <div className="flex flex-1 flex-col gap-1 px-1.5 pb-1.5 pt-1 text-center">
          <span className="text-xs font-bold leading-tight text-text">{nom}</span>
          <span className="text-[11px] leading-tight text-text-muted">{ligneFonction(r) || "À préciser"}</span>
          {reperes.length > 0 && (
            <span className="flex flex-wrap justify-center gap-1">
              {reperes.map((x) => (
                <span key={x.cle} title={x.titre} className="rounded-full border border-text bg-ink px-1.5 text-[10px] font-bold leading-4 text-text">
                  {x.texte}
                </span>
              ))}
            </span>
          )}
          <span className={cn("mt-auto rounded border px-1 py-0.5 text-[10px] font-bold uppercase leading-tight text-text", tone.cardBorder, tone.cardBg)}>
            {libelleStatut(r)}
          </span>
        </div>
      </div>
    );
  }

  function carteTrombi(r: Row) {
    const cardDelai = convocationDelai(r, now);
    const tone = statutRowClasses(r.statut);
    const ouverte = cartesDetaillees || cartesOuvertes.has(r.id);
    return (
      <div
        key={r.id}
        data-envol={r.figurant_id}
        className={cn(
          "carte-survol relative flex flex-col items-center gap-2 rounded-xl border p-3 text-center transition-colors hover:border-coral/60",
          repliees.has(r.id) ? "ligne-repli" : arrives.has(r.id) && "ligne-arrivee",
          r.reponse_recue ? "border-yellow-fluo bg-yellow-fluo/30 hover:border-yellow-fluo" : cn(tone.cardBorder, tone.cardBg)
        )}
      >
        <input
          type="checkbox"
          checked={selected.has(r.id)}
          onChange={() => toggle(r.id)}
          className="absolute left-2 top-2 z-10 h-4 w-4 rounded border-border accent-coral"
        />
        {previewIndexByBookingId.has(r.id) && (
          <PreviewButton
            items={previewItems}
            index={previewIndexByBookingId.get(r.id)!}
            className="absolute right-2 top-2 z-10 flex h-6 w-6 max-sm:h-9 max-sm:w-9 max-sm:text-base items-center justify-center rounded-full bg-ink/80 text-xs hover:bg-ink"
          />
        )}
        <Link href={`/bookings/${r.id}`} className="flex w-full flex-col items-center gap-2">
          <div className="relative aspect-square w-full overflow-hidden rounded-lg bg-ink-raised-2">
            {r.portraitUrl && (
              <Image
                src={r.portraitUrl}
                alt=""
                fill
                sizes="(min-width: 1024px) 20vw, (min-width: 768px) 25vw, (min-width: 640px) 33vw, 50vw"
                className="object-cover"
              />
            )}
            {r.portraitUrl && (() => {
              const gallery = toGalleryPhotos(r.photos);
              return <ZoomButton src={r.portraitUrl!} gallery={gallery} index={galleryIndexOfUrl(gallery, r.portraitUrl)} />;
            })()}
            {r.raccord && (
              <span className="absolute right-1 top-1 z-10">
                <RaccordBadge expanded={expandedRaccord.has(r.id)} onToggle={() => toggleRaccordExpanded(r.id)} />
              </span>
            )}
          </div>
          <div className="text-sm font-medium">
            {r.figurants ? nomComplet(r.figurants) : "—"}
          </div>
          <BadgeMesBooking mes={r.mes} />
          {ageEtVille(r) && <div className="-mt-1 text-xs text-text-muted">{ageEtVille(r)}</div>}
          {boutonPartenaire(r)}
          {alerteMail(r)}
          {alerteAilleurs(r)}
          {alerteChangement(r)}
          {alerteMoins16(r)}
          <TempsTravailMineur compact naissance={r.figurants?.date_naissance} date={r.date} />
          <div className="flex flex-wrap justify-center gap-1" title="A répondu : à la proposition de booking (passe en CONFIRMÉ) / à la convocation (BIEN REÇU)">
            <label
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              title="A accepté la proposition de booking : passe en CONFIRMÉ"
              className={cn(
                "flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium",
                r.reponse_booking ? "bg-turquoise font-semibold text-white" : "border border-border-strong bg-ink text-text"
              )}
            >
              <input
                type="checkbox"
                checked={!!r.reponse_booking}
                disabled={pending}
                onChange={(e) => updateRow(r.id, { reponse_booking: e.target.checked })}
                className="h-3 w-3 rounded border-border accent-turquoise"
              />
              {r.reponse_booking ? "✓ Booking" : "Booking"}
            </label>
            <label
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              title="A répondu à la convocation (BIEN REÇU)"
              className={cn(
                "flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium",
                r.reponse_recue ? "bg-yellow font-semibold text-white" : "border border-border-strong bg-ink text-text"
              )}
            >
              <input
                type="checkbox"
                checked={r.reponse_recue}
                disabled={pending}
                onChange={(e) => updateRow(r.id, { reponse_recue: e.target.checked })}
                className="h-3 w-3 rounded border-border accent-yellow"
              />
              {r.reponse_recue ? "✓ Convoc" : "Convoc"}
            </label>
          </div>
          {ligneEchange(r)}
          {cardDelai && !(cardDelai.muted && r.echange) && (
            <div className={cn("text-[10px]", cardDelai.muted ? "text-yellow" : "text-turquoise")}>{cardDelai.text}</div>
          )}
          {r.essaiOk && <Badge tone="turquoise">Essai OK</Badge>}
          {r.indispoMotif !== undefined && (
            <Badge tone="danger" title={r.indispoMotif ? `Indisponible déclaré·e : ${r.indispoMotif}` : "Indisponible déclaré·e"}>
              ⚠ Indispo
            </Badge>
          )}
          {(r.indemnites ?? []).map((ind) => (
            <Badge key={ind.id} tone="yellow" title={`${ind.montant.toFixed(2)} €`}>
              {ind.label}
            </Badge>
          ))}
          {(r.majorations ?? []).map((m) => (
            <Badge key={m.id} tone="turquoise" title={formatMajorationValeur(m)}>
              {m.label}
            </Badge>
          ))}
        </Link>
        <MenuStatut
          value={r.statut}
          options={STATUTS}
          disabled={pending}
          onChange={(statut) => updateRow(r.id, { statut })}
          label={`Statut de ${r.figurants ? nomComplet(r.figurants) : "ce profil"}`}
        />
        <p className="text-xs font-medium">
          {[r.fonction, r.cachet, r.heure_convocation?.slice(0, 5)].filter(Boolean).join(" · ") || (
            <span className="text-text-muted">Fonction et heure à préciser</span>
          )}
        </p>
        {r.notes && !ouverte && <p className="line-clamp-2 w-full text-left text-[11px] text-text-muted">📝 {r.notes}</p>}
        <button
          type="button"
          aria-expanded={ouverte}
          onClick={() =>
            setCartesOuvertes((prev) => {
              const n = new Set(prev);
              if (n.has(r.id)) n.delete(r.id);
              else n.add(r.id);
              return n;
            })
          }
          disabled={cartesDetaillees}
          className="w-full rounded-full border border-border-strong px-2 py-0.5 text-[11px] font-semibold text-text hover:border-text disabled:hidden"
        >
          {ouverte ? "▲ Moins" : "✏️ Modifier, notes, messages…"}
        </button>
        {ouverte && detailsCarte(r)}
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col gap-3", selected.size > 0 && "pb-72")}>
      {fenetre}
      <datalist id="fonctions-suggestions">
        {fonctions.map((f) => (
          <option key={f} value={f} />
        ))}
      </datalist>

      {activeRows.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <div
            className={cn(
              "flex w-fit items-center gap-2 rounded-full border px-4 py-1.5 text-sm font-semibold",
              reponduCount === activeRows.length
                ? "border-yellow-fluo bg-yellow-fluo/40 text-text"
                : "border-border bg-ink-raised text-text-muted"
            )}
          >
            {reponduCount}/{activeRows.length} ont répondu à la convocation (BIEN REÇU)
          </div>
          {/* Femmes / hommes parmi celles et ceux qui viennent (30/12/2026), comme sur le trombi. */}
          <span className="rounded-full border border-border bg-ink-raised px-4 py-1.5 text-sm font-semibold text-text">
            👥 {compterGenres(activeRows.map((r) => r.figurants?.genre)).map((g) => g.libelle).join(" · ")}
          </span>
          {nonRepondusCount > 0 && (
            <button
              type="button"
              onClick={() => setOnlyNonRepondus((v) => !v)}
              className={cn(
                "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                onlyNonRepondus
                  ? "border-danger bg-danger/15 text-danger"
                  : "border-border-strong text-text hover:text-text"
              )}
            >
              {onlyNonRepondus ? "Voir tout le monde" : `Voir les ${nonRepondusCount} non-répondu${nonRepondusCount > 1 ? "s" : ""}`}
            </button>
          )}
          <Button type="button" variant="ghost" disabled={repliesPending} onClick={checkReplies}>
            {repliesPending ? "Vérification..." : "✉️ Vérifier les mails"}
          </Button>
          {projetId && date && <ReleveTextos onFini={relireReponses} />}
        </div>
      )}

      {messageToggleError && <p role="alert" className="text-sm text-danger">{messageToggleError}</p>}
      {(repliesError || lastCheckInfo || replies.length > 0) && (
        <div className="flex flex-col gap-2 rounded-xl border border-border bg-ink-raised px-4 py-3">
          {repliesError && <p className="text-sm text-danger">Échec de la vérification : {repliesError}</p>}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm">
              {lastCheckInfo}
              {replies.length > 0 && (
                <span className={lastCheckInfo ? "ml-2 font-semibold" : "font-semibold"}>
                  💬 {replies.length} réponse{replies.length > 1 ? "s" : ""} à traiter
                  {reponsesParFigurant.size !== replies.length &&
                    `, de ${reponsesParFigurant.size} personne${reponsesParFigurant.size > 1 ? "s" : ""}`}{" "}
                  : chacune est en bulle au-dessus de sa carte.
                </span>
              )}
            </span>
            {replies.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" taille="petit" onClick={() => ouvrirReponses(null)}>
                  Les passer en revue
                </Button>
                <button
                  type="button"
                  aria-pressed={voirSeulementReponses}
                  onClick={() => setSeulementReponses((v) => !v)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
                    voirSeulementReponses ? "border-text bg-text text-ink" : "border-border-strong text-text hover:border-text"
                  )}
                >
                  Voir seulement ces profils
                </button>
                <Button variant="ghost" taille="petit" type="button" onClick={clearReplies}>
                  Tout marquer traité
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      {changes.size > 0 && (
        <section aria-label="Convocations à corriger" className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-text bg-ink-raised px-4 py-3">
          <p className="text-sm font-bold text-text">
            ⚠️ L&apos;heure ou le lieu a changé depuis la convocation de {changes.size} personne{changes.size > 1 ? "s" : ""} : pas encore prévenue{changes.size > 1 ? "s" : ""}
          </p>
          <Button type="button" onClick={() => setAPrevenir([...changes.keys()])}>
            {changes.size > 1 ? `Prévenir les ${changes.size}` : "Prévenir"}
          </Button>
        </section>
      )}

      {/* Moins de 16 ans (30/12/2026, Loïc : « il faudrait pas qu'on lui propose le 11 février par erreur »). */}
      {moins16.length > 0 && (
        <section aria-label="Moins de 16 ans" className="flex flex-col gap-1.5 rounded-2xl border-2 border-text bg-ink-raised px-4 py-3">
          <p className="text-sm font-bold text-text">
            ⚠️ {moins16.length} personne{moins16.length > 1 ? "s" : ""} de moins de 16 ans le jour du tournage : autorisation DRIEETS obligatoire
          </p>
          <ul className="flex flex-col gap-0.5 text-sm text-text">
            {moins16.map((m) => (
              <li key={`${m.nom}-${m.seizeAnsLe}`}>
                <strong className="font-bold">{m.nom}</strong> — <strong className="font-bold">{phraseDossier(m.dossier, aujourdhuiParis)}</strong>. 16 ans le{" "}
                {dateFr(m.seizeAnsLe)} : embauche sans DRIEETS à partir de cette date.
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Couples incomplets (30/12/2026, Loïc : « des warning, attention il manque le/la partenaire »). Dans la page,
          au-dessus de la liste : jamais en bandeau flottant. Le pictogramme et le texte portent l'information. */}
      {incomplets.length > 0 && (
        <section aria-label="Couples incomplets" className="flex flex-col gap-2 rounded-2xl border-2 border-text bg-ink-raised px-4 py-3">
          <p className="text-sm font-bold text-text">
            ⚠️ {incomplets.length} couple{incomplets.length > 1 ? "s" : ""} incomplet{incomplets.length > 1 ? "s" : ""} dans cette journée
          </p>
          <ul className="flex flex-col gap-1.5">
            {incomplets.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-2 text-sm text-text">
                <span>
                  {c.etat === "absent" ? (
                    <>
                      Il manque <strong className="font-bold">{c.partenaire}</strong>, partenaire de {c.personne}.
                    </>
                  ) : (
                    <>
                      <strong className="font-bold">{c.partenaire}</strong> ne vient plus (partenaire de {c.personne}).
                    </>
                  )}
                </span>
                {c.etat === "absent" && (
                  <Button type="button" variant="secondary" taille="petit" disabled={pending} onClick={() => ajouterPartenaire(c.id)}>
                    ＋ L&apos;ajouter à cette journée
                  </Button>
                )}
              </li>
            ))}
          </ul>
          <p className="text-xs text-text-muted">
            « ＋ L&apos;ajouter » met la personne dans la journée avec la même fonction, le même cachet et le même horaire. Aucun message n&apos;est envoyé.
          </p>
        </section>
      )}
      {coupleErreur && <p role="alert" className="text-sm font-semibold text-danger">{coupleErreur}</p>}

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
          placeholder="🔎 Prénom, nom, email ou téléphone…"
          aria-label="Chercher dans la journée"
          className="w-full max-w-xs rounded-full border-2 border-border-strong bg-ink px-4 py-1.5 text-sm outline-none focus:border-text"
        />
        <button
          type="button"
          aria-expanded={plusDeFiltres}
          onClick={() => setPlusDeFiltres((v) => !v)}
          className={cn(
            "rounded-full border-2 px-3 py-1 text-xs font-semibold transition-colors",
            plusDeFiltres || nbFiltresActifs > 0 ? "border-text bg-text text-ink" : "border-border-strong text-text hover:border-text"
          )}
        >
          {plusDeFiltres ? "▲" : "▼"} Filtres et regroupement{nbFiltresActifs > 0 ? ` (${nbFiltresActifs} actif${nbFiltresActifs > 1 ? "s" : ""})` : ""}
        </button>
        <span className="text-xs font-medium text-text-muted">Vue :</span>
        {[
          { value: "liste" as const, label: "📋 Liste" },
          { value: "trombi" as const, label: "🖼️ Trombinoscope" },
        ].map((v) => (
          <button
            key={v.value}
            type="button"
            onClick={() => setViewMode(v.value)}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
              viewMode === v.value
                ? "border-coral bg-coral/15 text-coral"
                : "border-border-strong text-text hover:text-text"
            )}
          >
            {v.label}
          </button>
        ))}
        {viewMode === "trombi" && (
          <span className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-text-muted">Cartes :</span>
            {STYLES_CARTES.map((c) => (
              <button
                key={c.value}
                type="button"
                title={c.aide}
                aria-pressed={styleCartes === c.value}
                onClick={() => choisirStyleCartes(c.value)}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
                  styleCartes === c.value ? "border-coral bg-coral text-ink" : "border-border-strong text-text hover:border-text"
                )}
              >
                {c.label}
              </button>
            ))}
          </span>
        )}
        {viewMode === "trombi" && styleCartes !== "visages" && (
          <button
            type="button"
            aria-pressed={cartesDetaillees}
            onClick={() => setCartesDetaillees((v) => !v)}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
              cartesDetaillees ? "border-text bg-text text-ink" : "border-border-strong text-text hover:border-text"
            )}
          >
            {cartesDetaillees ? "✓ Cartes détaillées" : "Cartes détaillées"}
          </button>
        )}
        {projetId && date && (
          <div className="ml-auto flex items-center gap-2">
            <span className="text-xs text-text-muted">
              {selected.size > 0 ? `Trombis / Fiches (${selected.size} sélectionné·e${selected.size > 1 ? "s" : ""})` : "Trombis / Fiches (tous)"}
            </span>
            <Link
              href={documentHref("trombis")}
              className="rounded-full border border-border-strong px-3 py-1 text-xs font-medium text-text hover:border-coral/60 hover:text-text"
            >
              🖼️ Trombis
            </Link>
            <Link
              href={documentHref("fiches")}
              className="rounded-full border border-border-strong px-3 py-1 text-xs font-medium text-text hover:border-coral/60 hover:text-text"
            >
              📏 Fiches mensuration
            </Link>
          </div>
        )}
        {filteredRows.length > 0 && (
          <button
            type="button"
            onClick={toggleAll}
            className={cn(
              "rounded-full border border-border-strong px-3 py-1 text-xs font-medium text-text hover:border-coral/60 hover:text-text",
              !(projetId && date) && "ml-auto"
            )}
          >
            {selected.size === filteredRows.length ? "⬜ Tout désélectionner" : "✅ Tout sélectionner"}
          </button>
        )}
      </div>

      {plusDeFiltres && (
      <div className="flex flex-col gap-2 rounded-xl border border-border-strong bg-ink-raised px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-text-muted">Grouper par :</span>
          {GROUP_DIMENSIONS.map((g) => {
            const idx = groupDims.indexOf(g.key);
            const active = idx !== -1;
            return (
              <button
                key={g.key}
                type="button"
                onClick={() =>
                  setGroupDims((prev) => (active ? prev.filter((d) => d !== g.key) : [...prev, g.key]))
                }
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                  active
                    ? "border-yellow bg-yellow/15 text-yellow"
                    : "border-border-strong text-text hover:text-text"
                )}
              >
                {active ? `${idx + 1}. ` : ""}
                {g.label}
              </button>
            );
          })}
          {groupDims.length > 0 && (
            <Button variant="ghost" taille="petit"
              type="button"
              onClick={() => setGroupDims([])}
            >
              Réinitialiser
            </Button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-text-muted">Filtrer fonction :</span>
          <button
            type="button"
            onClick={() => setActiveFonction(null)}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
              !activeFonction ? "border-coral bg-coral/15 text-coral" : "border-border-strong text-text hover:text-text"
            )}
          >
            Toutes
          </button>
          {fonctionsJournee.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setActiveFonction((prev) => (prev === f ? null : f))}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                activeFonction === f
                  ? "border-coral bg-coral/15 text-coral"
                  : "border-border-strong text-text hover:text-text"
              )}
            >
              {f}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-text-muted">Filtrer cachet :</span>
          <button
            type="button"
            onClick={() => setActiveCachet(null)}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
              !activeCachet ? "border-turquoise bg-turquoise/15 text-turquoise" : "border-border-strong text-text hover:text-text"
            )}
          >
            Tous
          </button>
          {CACHETS.map((c) => {
            const count = cachetCounts.get(c) ?? 0;
            return (
              <button
                key={c}
                type="button"
                disabled={count === 0}
                onClick={() => setActiveCachet((prev) => (prev === c ? null : c))}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-medium transition-colors disabled:opacity-30",
                  activeCachet === c
                    ? "border-turquoise bg-turquoise/15 text-turquoise"
                    : "border-border-strong text-text hover:text-text"
                )}
              >
                {c} ({count})
              </button>
            );
          })}
        </div>
      </div>
      )}

      {hiddenIds.size > 0 && (
        <div className="flex items-center gap-3 text-xs text-text-muted">
          <span>{hiddenIds.size} masqué{hiddenIds.size > 1 ? "s" : ""}</span>
          <Button variant="ghost" taille="petit" type="button" onClick={() => setHiddenIds(new Set())}>
            Tout réafficher
          </Button>
        </div>
      )}

      {archivedCount > 0 && (
        <div className="flex items-center gap-3 text-xs text-text-muted">
          <span>
            {archivedCount} indisponible{archivedCount > 1 ? "s" : ""}/annulé{archivedCount > 1 ? "s" : ""} masqué
            {archivedCount > 1 ? "s" : ""} (contacté{archivedCount > 1 ? "s" : ""} précédemment)
          </span>
          <Button variant="ghost" taille="petit" type="button" onClick={() => setShowArchived((v) => !v)}>
            {showArchived ? "Masquer à nouveau" : "Afficher"}
          </Button>
        </div>
      )}

      {(() => {
        const r = reponsesDe ? (rows.find((x) => x.figurant_id === reponsesDe) ?? null) : null;
        const reponses = reponsesDe ? reponsesParFigurant.get(reponsesDe) : undefined;
        if (!r || !reponses || !reponsesDe) return null;
        const nom = r.figurants ? nomComplet(r.figurants) : "ce profil";
        return (
          <FenetreReponses
            key={reponsesDe}
            nom={nom}
            detail={[r.fonction, r.cachet, r.heure_convocation?.slice(0, 5)].filter(Boolean).join(" · ") || "Fonction et heure à préciser"}
            photo={
              r.portraitUrl ? (
                // Un clic sur la photo l'agrandit, avec les autres photos du profil.
                <span className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-ink-raised-2">
                  <ZoomableImage
                    src={r.portraitUrl}
                    sizes="64px"
                    gallery={toGalleryPhotos(r.photos)}
                    index={galleryIndexOfUrl(toGalleryPhotos(r.photos), r.portraitUrl)}
                  />
                </span>
              ) : undefined
            }
            reponses={reponses}
            statut={r.statut}
            onStatut={(statut) => updateRow(r.id, { statut })}
            reponseBooking={!!r.reponse_booking}
            onReponseBooking={(v) => updateRow(r.id, { reponse_booking: v })}
            convocationEnvoyee={r.convocation_envoyee}
            reponseRecue={r.reponse_recue}
            onReponseRecue={(v) => updateRow(r.id, { reponse_recue: v })}
            pending={pending}
            autresPersonnes={reponsesParFigurant.size - 1}
            onTraite={() => marquerTraite(reponsesDe)}
            onSuivante={() => ouvrirReponses(reponsesDe)}
            onRepondre={async (texte) => {
              const dernier = reponses[reponses.length - 1];
              const sujet = dernier?.sujet ? (/^re\s*:/i.test(dernier.sujet) ? dernier.sujet : `Re: ${dernier.sujet}`) : undefined;
              // Arrivée par mail : la réponse part dans la même conversation (le serveur reprend l'objet du mail).
              const mailRecu = [...reponses].reverse().find((x) => x.parMail);
              const res = await recordBookingMessage(reponsesDe, texte, r.figurants?.email ?? null, sujet, projetId, r.id, undefined, mailRecu?.messageId ?? null);
              return res?.error ?? null;
            }}
            erreur={erreurReponse ?? (rowError?.id === r.id ? rowError.message : null)}
            onClose={() => setReponsesDe(null)}
          />
        );
      })()}

      {changeDateMessage && (
        <Modale titre="🔀 Changement de date" onClose={() => setChangeDateMessage(null)}>
          <p className="text-sm font-medium text-turquoise">{changeDateMessage}</p>
          <div className="flex justify-end">
            <Button type="button" onClick={() => setChangeDateMessage(null)}>
              Fermer
            </Button>
          </div>
        </Modale>
      )}

      {changeDateOpen && projetId && (
        <Modale titre="🔀 Changer de date" onClose={() => setChangeDateOpen(false)} bloquee={pending}>
          <ChangeDateBar
            bookingIds={figee.bookingIds}
            profilIds={figee.figurantIds}
            currentDate={date}
            autresJournees={autresJournees}
            onDone={(message) => {
              setChangeDateOpen(false);
              setSelected(new Set());
              setChangeDateMessage(message);
            }}
            onPartial={(restantIds) => setSelected(new Set(restantIds))}
          />
        </Modale>
      )}

      {aPrevenir && projetId && date && (
        <PrevenirChangement
          personnes={rows.flatMap((r): PersonneAPrevenir[] => {
            const changement = aPrevenir.includes(r.id) ? changes.get(r.id) : undefined;
            return changement && r.figurant_id
              ? [{ bookingId: r.id, figurantId: r.figurant_id, prenom: r.figurants?.prenom ?? "", nom: r.figurants?.nom ?? "", email: r.figurants?.email ?? null, telephone: r.figurants?.telephone ?? null, heure: r.heure_convocation?.slice(0, 5) ?? null, changement }]
              : [];
          })}
          lieu={lieuDuJour}
          projetId={projetId}
          date={date}
          dateLongue={formatDateLong(date)}
          projetNom={projetNomPublic(rows[0]?.projets ?? null, "notre tournage")}
          signature={rows[0]?.projets?.signature ?? ""}
          publicOrigin={publicOrigin}
          onClose={() => setAPrevenir(null)}
        />
      )}

      {decalerOpen && projetId && date && (
        <Modale
          titre="⏱ Décaler la convocation"
          sousTitre={`${formatDateLong(date)} · ${figee.bookingIds.length} personne${figee.bookingIds.length > 1 ? "s" : ""} cochée${figee.bookingIds.length > 1 ? "s" : ""}`}
          large
          bloquee={decalerVerrou}
          onClose={() => setDecalerOpen(false)}
        >
          <DecalerConvocation
            projetId={projetId}
            date={date}
            dateLongue={formatDateLong(date)}
            projetNom={projetNomPublic(rows[0]?.projets ?? null, "notre tournage")}
            signature={rows[0]?.projets?.signature ?? ""}
            personnes={personnesDecalage(rows.filter((r) => figee.bookingIds.includes(r.id)))}
            publicOrigin={publicOrigin}
            onVerrou={setDecalerVerrou}
          />
        </Modale>
      )}

      {addDatesOpen && projetId && (
        <Modale titre="📅 Ajouter des dates" sousTitre={`${figee.figurantIds.length} personne${figee.figurantIds.length > 1 ? "s" : ""}`} onClose={() => setAddDatesOpen(false)} bloquee={pending}>
          <AddToJourneeBar
            figurantIds={figee.figurantIds}
            projets={[{ id: projetId, nom: rows[0]?.projets?.nom ?? "Ce projet" }]}
            onDone={() => setSelected(new Set())}
          />
        </Modale>
      )}

      {disposOpen && projetId && (
        <Modale titre="📅 Demander les disponibilités" sousTitre={`${figee.figurantIds.length} personne${figee.figurantIds.length > 1 ? "s" : ""}`} onClose={() => setDisposOpen(false)}>
          <DemanderDispos
            figurantIds={figee.figurantIds}
            projets={[{ id: projetId, nom: rows[0]?.projets?.nom ?? "Ce projet" }]}
            projetId={projetId}
            onDone={() => setSelected(new Set())}
          />
        </Modale>
      )}

      {castingOpen && projetId && (
        <Modale titre="🎬 Envoyer au casting" sousTitre={`${figee.figurantIds.length} personne${figee.figurantIds.length > 1 ? "s" : ""}`} onClose={() => setCastingOpen(false)} bloquee={pending}>
          <AddToCastingBar
            figurantIds={figee.figurantIds}
            projets={[{ id: projetId, nom: rows[0]?.projets?.nom ?? "Ce projet" }]}
            onDone={() => setSelected(new Set())}
          />
        </Modale>
      )}

      {essayageOpen && projetId && (
        <Modale titre="👗 Envoyer à un essayage" sousTitre={`${figee.figurantIds.length} personne${figee.figurantIds.length > 1 ? "s" : ""}`} onClose={() => setEssayageOpen(false)} bloquee={pending}>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={essayageDate}
              onChange={(e) => setEssayageDate(e.target.value)}
              disabled={pending}
              className="rounded-full border border-border bg-ink px-4 py-1.5 text-sm outline-none disabled:opacity-60"
            />
            <input
              value={essayageLieu}
              onChange={(e) => setEssayageLieu(e.target.value)}
              placeholder="Autre lieu (sinon celui du projet)"
              disabled={pending}
              className="rounded-full border border-border bg-ink px-4 py-1.5 text-sm outline-none disabled:opacity-60"
            />
            <Button type="button" variant="turquoise" disabled={pending || !essayageDate || selected.size === 0} onClick={sendToEssayage}>
              {pending ? "Envoi..." : "Envoyer"}
            </Button>
          </div>
          {essayageResult && <p className="text-sm font-medium">{essayageResult}</p>}
        </Modale>
      )}

      {/* Après une modification en masse, la barre reste à sa place le temps de pouvoir revenir en arrière : elle
          s'efface dès qu'on recoche quelqu'un ou qu'on la ferme. */}
      {selected.size === 0 && (derniere || retourInfo) && (
        <div className="barre-montee pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-3">
          <div
            role="status"
            aria-label="Dernière modification de la sélection"
            className="pointer-events-auto flex w-full max-w-3xl flex-wrap items-center gap-2 rounded-2xl border-2 border-text bg-ink px-4 py-3 shadow-xl"
          >
            <span className="min-w-0 flex-1 text-sm font-semibold text-text">
              {derniere
                ? `✏️ ${derniere.nombre} personne${derniere.nombre > 1 ? "s" : ""} modifiée${derniere.nombre > 1 ? "s" : ""} : ${resumeModification(derniere.applique, (st) => STATUTS.find((x) => x.value === st)?.label ?? st)}.`
                : retourInfo}
            </span>
            {derniere && (
              <Button type="button" variant="secondary" disabled={pending} onClick={annulerDerniere}>
                {pending ? "…" : "↩︎ Annuler cette modification"}
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setDerniere(null);
                setRetourInfo(null);
              }}
            >
              Fermer
            </Button>
          </div>
        </div>
      )}

      {selected.size > 0 && (
        <>
        <div className="barre-montee pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-3">
          <div
            role="region"
            aria-label="Actions sur la sélection"
            className="pointer-events-auto flex max-h-[50vh] w-full max-w-5xl flex-col gap-2.5 overflow-y-auto rounded-2xl border-2 border-text bg-ink px-4 py-3 shadow-xl"
          >
            <div className="flex flex-wrap items-center gap-2">
              <b className="text-base">
                {selected.size} sélectionné·e{selected.size > 1 ? "s" : ""}
              </b>
              <Button type="button" disabled={pending} onClick={() => { setBulkError(null); setModifierOpen(true); }}>
                ✏️ Modifier statut, fonction, cachet, heure…
              </Button>
              <span className="flex-1" />
              <Button type="button" variant="ghost" onClick={() => setSelected(new Set())}>
                Annuler
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-2 border-t border-border pt-2.5">
              <span className="text-xs font-semibold text-text-muted">Envoyer :</span>
              <Button type="button" variant="secondary" disabled={pending || sendPending} onClick={openConvocationConfirm}>
                📨 Convocation
              </Button>
              <Button type="button" variant="secondary" disabled={pending || sendPending} onClick={openLibreCompose}>
                💬 Message libre
              </Button>
              {projetId && date && (
                <Button type="button" variant="secondary" disabled={pending || sendPending} onClick={() => ouvrirOutil("decaler")}>
                  ⏱ Décaler la convocation
                </Button>
              )}
              {projetId && (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={pending}
                  onClick={() => {
                    setEspacePersoResult(null);
                    setEspacePersoOpen(true);
                  }}
                >
                  🔗 Lien espace perso
                </Button>
              )}
              {projetId && date && (
                <>
                  <AnchorButton variant="secondary" href={documentHref("trombis")}>
                    🖼️ Trombi
                  </AnchorButton>
                  <AnchorButton variant="secondary" href={documentHref("fiches")}>
                    📏 Fiches mensuration
                  </AnchorButton>
                </>
              )}
              <Button type="button" variant="secondary" onClick={copierNoms} aria-live="polite">
                {nomsCopies > 0 ? `✓ ${nomsCopies} nom${nomsCopies > 1 ? "s" : ""} copié${nomsCopies > 1 ? "s" : ""}` : "📋 Copier les noms"}
              </Button>
            </div>
            {projetId && (
              <div className="flex flex-wrap items-center gap-2 border-t border-border pt-2.5">
                <span className="text-xs font-semibold text-text-muted">Déplacer :</span>
                <Button type="button" variant="secondary" disabled={pending} onClick={() => ouvrirOutil("changeDate")}>
                  🔀 Changer de date
                </Button>
                <Button type="button" variant="secondary" disabled={pending} onClick={() => ouvrirOutil("addDates")}>
                  📅 Ajouter des dates
                </Button>
                <Button type="button" variant="secondary" disabled={pending} onClick={() => ouvrirOutil("dispos")}>
                  📅 Demander les dispos
                </Button>
                <Button type="button" variant="secondary" disabled={pending} onClick={() => ouvrirOutil("essayage")}>
                  👗 Essayage
                </Button>
                <Button type="button" variant="secondary" disabled={pending} onClick={() => ouvrirOutil("casting")}>
                  🎬 Casting
                </Button>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2 border-t border-border pt-2.5">
              <span className="text-xs font-semibold text-text-muted">Ranger :</span>
              <Button type="button" variant="secondary" disabled={pending} onClick={mettreEnReserve}>
                🗄️ Mettre en réserve
              </Button>
              {projetId && couplesSelection.former && (
                <Button type="button" variant="secondary" disabled={pending} onClick={formerCouple}>
                  👫 Mettre en couple
                </Button>
              )}
              {projetId && couplesSelection.separer.length > 0 && (
                <Button type="button" variant="secondary" disabled={pending} onClick={separerCouples}>
                  ✂️ Séparer le couple
                </Button>
              )}
              <Button type="button" variant="ghost" disabled={pending} onClick={hideSelection}>
                ✖️ Masquer de l&apos;écran
              </Button>
              <Button type="button" variant="danger" disabled={pending} onClick={retirerSelection}>
                🗑 Retirer de la journée
              </Button>
            </div>
            {bulkError && !modifierOpen && <p role="alert" className="text-xs text-danger">{bulkError}</p>}
          </div>
        </div>

          {modifierOpen && (
            <Modale
              titre="✏️ Modifier la sélection"
              sousTitre={`${selected.size} personne${selected.size > 1 ? "s" : ""} — ce que tu laisses sur « inchangé » ne bouge pas`}
              onClose={() => setModifierOpen(false)}
              bloquee={pending}
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1 text-xs font-semibold text-text-muted">
                  Statut
                  <SelectMenu value={bulkStatut} onChange={(e) => setBulkStatut(e.target.value)} disabled={pending} className="w-full rounded-full border border-border-strong bg-ink px-4 py-1.5 text-sm outline-none disabled:opacity-60">
                    <option value="">Inchangé</option>
                    {STATUTS.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </SelectMenu>
                </label>
                <label className="flex flex-col gap-1 text-xs font-semibold text-text-muted">
                  Fonction
                  <FonctionSelect
                    value={bulkFonction || null}
                    besoins={fonctionsBesoins}
                    autres={autresFonctions}
                    videLabel="Inchangée"
                    disabled={pending}
                    className="w-full rounded-full border border-border-strong bg-ink px-4 py-1.5 text-sm outline-none disabled:opacity-60"
                    onChange={(fonction) => setBulkFonction(fonction ?? "")}
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs font-semibold text-text-muted">
                  Cachet
                  <SelectMenu value={bulkCachet} onChange={(e) => setBulkCachet(e.target.value)} disabled={pending} className="w-full rounded-full border border-border-strong bg-ink px-4 py-1.5 text-sm outline-none disabled:opacity-60">
                    <option value="">Inchangé</option>
                    {CACHETS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </SelectMenu>
                </label>
                <label className="flex flex-col gap-1 text-xs font-semibold text-text-muted">
                  Heure de convocation (vide = inchangée)
                  <input type="time" value={bulkHeure} onChange={(e) => setBulkHeure(e.target.value)} disabled={pending} className="w-full rounded-full border border-border-strong bg-ink px-4 py-1.5 text-sm outline-none disabled:opacity-60" />
                </label>
              </div>
              {bulkError && <p role="alert" className="text-sm text-danger">{bulkError}</p>}
              {(projetIndemnites.length > 0 || baremeMajorations.length > 0) && (
                <div className="flex flex-col gap-1 border-t border-border pt-3 text-xs font-semibold text-text-muted">
                  Indemnité ou majoration (appliquée dès que tu la choisis)
                <SelectMenu
                  onChange={(e) => {
                    const [kind, id] = e.target.value.split(":");
                    if (kind === "indemnite") applyBulkIndemnite(id);
                    else if (kind === "majoration") applyBulkMajoration(id);
                    e.target.value = "";
                  }}
                  disabled={pending}
                  defaultValue=""
                  className="w-full rounded-full border border-border-strong bg-ink px-4 py-1.5 text-sm outline-none disabled:opacity-60"
                >
                  <option value="" disabled>
                    {pending ? "Mise à jour..." : "Choisir…"}
                  </option>
                  {projetIndemnites.length > 0 && (
                    <optgroup label="Indemnités du projet">
                      {projetIndemnites.map((ind) => (
                        <option key={ind.id} value={`indemnite:${ind.id}`}>
                          {ind.label} ({ind.montant.toFixed(2)} €)
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {baremeMajorations.length > 0 && (
                    <optgroup label="Majorations barème">
                      {baremeMajorations.map((m) => (
                        <option key={m.id} value={`majoration:${m.id}`}>
                          {m.label} ({formatMajorationValeur(m)})
                        </option>
                      ))}
                    </optgroup>
                  )}
                </SelectMenu>
                </div>
              )}
              <div className="flex flex-wrap justify-end gap-2">
                <Button type="button" variant="ghost" disabled={pending} onClick={() => setModifierOpen(false)}>
                  Annuler
                </Button>
                <Button
                  type="button"
                  disabled={pending || (!bulkStatut && !bulkFonction.trim() && !bulkCachet && !bulkHeure)}
                  onClick={applyBulkChanges}
                >
                  {pending ? "Mise à jour..." : "Appliquer"}
                </Button>
              </div>
            </Modale>
          )}

          {espacePersoOpen && projetId && (
            <Modale titre="🔗 Lien espace perso" onClose={() => setEspacePersoOpen(false)} bloquee={pending}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm">
                Envoyer le lien d&apos;espace perso à {selectedWithEmail.length} personne
                {selectedWithEmail.length > 1 ? "s" : ""}
                {selectedWithoutEmail > 0 && (
                  <span className="ml-2 text-xs text-danger">
                    ({selectedWithoutEmail} sans email, ignoré{selectedWithoutEmail > 1 ? "s" : ""})
                  </span>
                )}
              </span>
              <Button
                type="button"
                variant="turquoise"
                disabled={pending || selectedWithEmail.length === 0}
                onClick={sendEspacePerso}
              >
                {pending ? "Envoi..." : "Envoyer"}
              </Button>
              {espacePersoResult && (
                <span className="text-xs text-text-muted">
                  {espacePersoResult.sent} envoyé{espacePersoResult.sent > 1 ? "s" : ""}
                  {espacePersoResult.failed > 0 ? `, ${espacePersoResult.failed} échec(s)` : ""}
                  {espacePersoResult.dejaCompte
                    ? `, ${espacePersoResult.dejaCompte} ignoré${espacePersoResult.dejaCompte > 1 ? "s" : ""} (compte déjà créé)`
                    : ""}
                  .
                </span>
              )}
            </div>
            </Modale>
          )}

          {messageMode === "convocation-confirm" && (
            <Modale titre="📨 Envoyer la convocation" onClose={cancelMessageComposer} bloquee={sendPending}>
            <div className="flex flex-col gap-3">
              {resetConvocationError && <p role="alert" className="text-sm text-danger">{resetConvocationError}</p>}
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">
                  Envoyer la convocation par email à {convocationAEnvoyer.length} personne
                  {convocationAEnvoyer.length > 1 ? "s" : ""}
                  {selectedWithoutEmail > 0 && (
                    <span className="ml-2 text-xs text-danger">
                      ({selectedWithoutEmail} sans email, ignoré{selectedWithoutEmail > 1 ? "s" : ""})
                    </span>
                  )}
                </span>
              </div>
              {(!rienAVerifier(verifConvocation) || moins16Convoques.length > 0 || mailsRevenus.length > 0) && (
                <div role="status" className="flex flex-col gap-1 rounded-lg border-2 border-text bg-ink p-3 text-sm text-text">
                  <p className="font-bold">⚠️ À vérifier avant d&apos;envoyer</p>
                  {verifConvocation.sansHeure.length > 0 && (
                    <p>
                      <strong className="font-bold">{verifConvocation.sansHeure.length} sans heure de convocation</strong> (le message dira
                      « une heure à confirmer ») : {listeCourte(verifConvocation.sansHeure)}.
                    </p>
                  )}
                  {verifConvocation.neViennentPlus.length > 0 && (
                    <p>
                      <strong className="font-bold">
                        {verifConvocation.neViennentPlus.length} ne {verifConvocation.neViennentPlus.length > 1 ? "viennent" : "vient"} plus
                      </strong>{" "}
                      (annulé·e ou désisté·e) et {verifConvocation.neViennentPlus.length > 1 ? "recevraient" : "recevrait"} quand même la convocation
                      : {listeCourte(verifConvocation.neViennentPlus)}.
                    </p>
                  )}
                  {verifConvocation.sansEmail.length > 0 && (
                    <p>
                      <strong className="font-bold">{verifConvocation.sansEmail.length} sans email</strong> : ne{" "}
                      {verifConvocation.sansEmail.length > 1 ? "recevront" : "recevra"} rien — {listeCourte(verifConvocation.sansEmail)}.
                    </p>
                  )}
                  {mailsRevenus.length > 0 && (
                    <p>
                      <strong className="font-bold">
                        {mailsRevenus.length} dont le dernier mail est revenu
                      </strong>{" "}
                      (adresse à corriger sur la fiche, ou texto) : {listeCourte(mailsRevenus)}.
                    </p>
                  )}
                  {moins16Convoques.length > 0 && (
                    <p>
                      <strong className="font-bold">{moins16Convoques.length} de moins de 16 ans ce jour-là</strong> (autorisation DRIEETS
                      obligatoire, la convocation part quand même) : {listeCourte(moins16Convoques)}.
                    </p>
                  )}
                  <p className="text-xs text-text-muted">Tu peux fermer et corriger, ou envoyer quand même.</p>
                </div>
              )}
              <div className="max-h-48 overflow-y-auto rounded-lg border border-border bg-ink p-2 text-xs">
                {convocationAEnvoyer.map((r) => (
                  <div key={r.id} className="flex items-center justify-between gap-2 py-0.5">
                    <span>{nomComplet(r.figurants)}</span>
                    <span className="text-text-muted">
                      {r.heure_convocation ? r.heure_convocation.slice(0, 5) : "heure à confirmer"}
                    </span>
                  </div>
                ))}
                {convocationAEnvoyer.length === 0 && (
                  <p className="text-text-muted">Personne à convoquer dans la sélection.</p>
                )}
              </div>
              {convocationDejaEnvoyee.length > 0 && (
                <div className="flex flex-col gap-1.5 rounded-lg border border-yellow/40 bg-yellow/10 p-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-yellow">
                      {convocationDejaEnvoyee.length} déjà convoqué{convocationDejaEnvoyee.length > 1 ? "s" : ""} — ne{" "}
                      {convocationDejaEnvoyee.length > 1 ? "seront" : "sera"} pas renvoyé
                      {convocationDejaEnvoyee.length > 1 ? "s" : ""}
                    </span>
                    <Button variant="ghost" taille="petit"
                      type="button"
                      disabled={pending}
                      onClick={() => reinitialiserConvocation(convocationDejaEnvoyee.map((r) => r.id))}
                    >
                      Réinitialiser leur envoi
                    </Button>
                  </div>
                  {convocationDejaEnvoyee.map((r) => (
                    <div key={r.id} className="flex items-center justify-between gap-2 text-text-muted">
                      <span>{nomComplet(r.figurants)}</span>
                      <Button variant="ghost" taille="petit"
                        type="button"
                        disabled={pending}
                        onClick={() => reinitialiserConvocation([r.id])}
                      >
                        Réinitialiser
                      </Button>
                    </div>
                  ))}
                </div>
              )}
              {!!sendResult?.partiels && (
                <p role="alert" className="text-xs text-danger">{sendResult.partiels} message(s) enregistré(s), mais l’email a échoué ou son statut est inconnu. Vérifie les échanges avant tout nouvel envoi pour éviter les doublons.</p>
              )}
              {!!sendResult?.unmarked && (
                <p role="alert" className="text-xs text-danger">{sendResult.unmarked} email(s) envoyé(s), mais leur statut n’a pas pu être enregistré. Vérifie les convocations avant tout nouvel envoi pour éviter les doublons.</p>
              )}
              {sendResult && (
                <p className="text-xs text-text-muted">
                  {sendResult.sent} envoyé{sendResult.sent > 1 ? "s" : ""}
                  {sendResult.failed > 0 ? `, ${sendResult.failed} échec(s)` : ""}.
                </p>
              )}
              <PiecesDuMessage
                pieces={piecesConvocation}
                note="Fichiers de la convocation de cette journée : joints aux mails, en lien pour les textos. Pour en changer : « ⚙ Calibrer la convocation »."
              />
              <BoutonEssai
                projetId={projetId ?? null}
                pour={convocationAEnvoyer[0] ? nomComplet(convocationAEnvoyer[0].figurants) : null}
                disabled={sendPending}
                pieceIds={piecesConvocation.map((p) => p.id)}
                message={() => {
                  const { subject, body } = convocationFor(convocationAEnvoyer[0]);
                  return { sujet: subject, corps: body };
                }}
              />
              <div className="flex flex-wrap justify-end gap-2">
                <Button type="button" variant="ghost" disabled={sendPending} onClick={cancelMessageComposer}>
                  Annuler
                </Button>
                <EnvoyerTextos
                  libelle={`📱 En textos (${selectedRows.length})`}
                  onEnvoye={() => void prolongerPiecesEnvoi(piecesConvocation.map((p) => p.id))}
                  destinataires={selectedRows
                    .filter((r) => r.figurants)
                    .map((r) => ({
                      nom: nomComplet(r.figurants),
                      telephone: r.figurants!.telephone,
                      texte: texteAvecLiens(convocationFor(r).body, piecesConvocation, origineSite()),
                      figurantId: r.figurant_id ?? null,
                      projetId: projetId ?? null,
                    }))}
                />
                <Button
                  type="button"
                  disabled={sendPending || convocationAEnvoyer.length === 0}
                  onClick={confirmSendConvocation}
                >
                  <LibelleEnvoi etat={sendPending ? "envoi" : "pret"}>Confirmer et envoyer ({convocationAEnvoyer.length})</LibelleEnvoi>
                </Button>
              </div>
            </div>
            </Modale>
          )}

          {(messageMode === "libre-compose" || messageMode === "libre-confirm") && (
            <Modale titre="💬 Message libre" onClose={cancelMessageComposer} bloquee={sendPending}>
            <div className="flex flex-col gap-3">
              <span className="text-sm font-medium">
                Message libre pour {selectedWithEmail.length} personne{selectedWithEmail.length > 1 ? "s" : ""}
                {selectedWithoutEmail > 0 && (
                  <span className="ml-2 text-xs text-danger">
                    ({selectedWithoutEmail} sans email, ignoré{selectedWithoutEmail > 1 ? "s" : ""})
                  </span>
                )}
              </span>

              {messageMode === "libre-compose" && (
                <>
                  {templates.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs text-text-muted">Modèle :</span>
                      <button
                        type="button"
                        onClick={() => applyLibreTemplate()}
                        className="rounded-full border border-border-strong px-3 py-1 text-xs font-medium text-text hover:text-text"
                      >
                        Vierge
                      </button>
                      {templates.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => applyLibreTemplate(t)}
                          className="rounded-full border border-border-strong px-3 py-1 text-xs font-medium text-text hover:border-coral/60 hover:text-text"
                        >
                          {nomModele(t)}
                        </button>
                      ))}
                    </div>
                  )}
                  <PiecesDuMessage pieces={piecesLibre} onRetirer={(id) => setLibreRetirees((r) => [...r, id])} />
                  <Input value={libreSubject} onChange={(e) => setLibreSubject(e.target.value)} placeholder="Sujet" />
                  <textarea
                    data-lettre
                    value={libreMessage}
                    data-requis
                    onChange={(e) => setLibreMessage(e.target.value)}
                    placeholder="Votre message"
                    rows={8}
                    className="w-full rounded-lg border border-border bg-ink px-3 py-2 text-sm outline-none focus:border-coral"
                  />
                  <BoutonEssai
                    projetId={projetId ?? null}
                    pour={selectedWithEmail[0] ? nomComplet(selectedWithEmail[0].figurants) : null}
                    disabled={!libreMessage.trim()}
                    pieceIds={piecesLibre.map((p) => p.id)}
                    message={() => {
                      const tokens = rowTokens(selectedWithEmail[0], journeeLieu);
                      return { sujet: substituteTokens(libreSubject, tokens), corps: substituteTokens(libreMessage, tokens) };
                    }}
                  />
                  <div className="flex flex-wrap justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={cancelMessageComposer}>
                      Annuler
                    </Button>
                    <EnvoyerTextos
                      libelle={`📱 En textos (${selectedRows.length})`}
                      disabled={!libreMessage.trim()}
                      onEnvoye={() => {
                        enregistrerDernierMessage("journee-libre", libreSubject, libreMessage);
                        void prolongerPiecesEnvoi(piecesLibre.map((p) => p.id));
                      }}
                      destinataires={selectedRows
                        .filter((r) => r.figurants)
                        .map((r) => ({
                          nom: nomComplet(r.figurants),
                          telephone: r.figurants!.telephone,
                          texte: texteAvecLiens(substituteTokens(libreMessage, rowTokens(r, journeeLieu)), piecesLibre, origineSite()),
                          figurantId: r.figurant_id ?? null,
                          projetId: projetId ?? null,
                        }))}
                    />
                    <Button
                      type="button"
                      disabled={!libreMessage.trim() || selectedWithEmail.length === 0}
                      onClick={() => setMessageMode("libre-confirm")}
                    >
                      Prévisualiser ({selectedWithEmail.length})
                    </Button>
                  </div>
                </>
              )}

              {messageMode === "libre-confirm" && (
                <>
                  <div className="max-h-48 overflow-y-auto rounded-lg border border-border bg-ink p-2 text-xs">
                    {selectedWithEmail.map((r) => (
                      <div key={r.id} className="py-0.5">
                        {nomComplet(r.figurants)}
                      </div>
                    ))}
                  </div>
                  {sendResult && (
                    <p className="text-xs text-text-muted">
                      {sendResult.sent} envoyé{sendResult.sent > 1 ? "s" : ""}
                      {sendResult.failed > 0 ? `, ${sendResult.failed} échec(s)` : ""}.
                    </p>
                  )}
                  {progressionLibre && <BarreProgression fait={progressionLibre.fait} total={progressionLibre.total} />}
                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={sendPending}
                      onClick={() => setMessageMode("libre-compose")}
                    >
                      Retour
                    </Button>
                    <Button type="button" disabled={sendPending} onClick={confirmSendLibre}>
                      <LibelleEnvoi etat={sendPending ? "envoi" : "pret"}>Confirmer et envoyer ({selectedWithEmail.length})</LibelleEnvoi>
                    </Button>
                  </div>
                </>
              )}
            </div>
            </Modale>
          )}
        </>
      )}

      {viewMode === "liste" && (
      <div className="overflow-x-auto rounded-2xl border border-border bg-ink-raised">
        <table className="w-full table-fixed text-sm">
          <thead>
            <tr className="border-b border-border text-left text-text-muted">
              <th className="w-10 px-4 py-3">
                <input
                  type="checkbox"
                  checked={selected.size === filteredRows.length && filteredRows.length > 0}
                  onChange={toggleAll}
                  className="h-4 w-4 rounded border-border accent-coral"
                />
              </th>
              <th className="w-14 px-4 py-3"></th>
              <th className="w-48 px-6 py-3 font-medium">Figurant</th>
              <th className="w-24 px-6 py-3 font-medium">Heure</th>
              <th className="w-32 px-6 py-3 font-medium">Fonction</th>
              <th className="w-36 px-6 py-3 font-medium">Cachet</th>
              <th className="w-44 px-6 py-3 font-medium">Statut</th>
              <th className="w-40 px-6 py-3 font-medium">Suivi</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((group) => (
              <Fragment key={group.label ?? "__all__"}>
                {group.label !== null && (
                  <tr key={`group-${group.label}`} className="bg-ink-raised-2/60">
                    <td colSpan={8} className="px-6 py-2 text-xs font-semibold uppercase tracking-wide text-text-muted">
                      <div className="flex items-center gap-3">
                        <span>
                          {group.label} ({group.rows.length})
                          <span className="normal-case text-text-muted/70">{repondusSuffix(group.rows)}</span>
                        </span>
                        <Button variant="ghost" taille="petit" className="normal-case tracking-normal"
                          type="button"
                          onClick={() => toggleGroup(group.rows)}
                        >
                          {group.rows.every((r) => selected.has(r.id)) ? "Désélectionner" : "Sélectionner le groupe"}
                        </Button>
                      </div>
                    </td>
                  </tr>
                )}
                {group.rows.map(renderRow)}
              </Fragment>
            ))}
            {filteredRows.length === 0 && (
              <tr>
                <td colSpan={8} className="px-6 py-10 text-center text-text-muted">
                  Aucun booking pour ce filtre.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      )}

      {viewMode === "trombi" && (
        <div className="flex flex-col gap-6">
          {groups.map((group) => (
            <div key={group.label ?? "__all__"} className="flex flex-col gap-3">
              {group.label !== null && (
                <div className="flex items-center gap-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                    {group.label} ({group.rows.length})
                    <span className="normal-case text-text-muted/70">{repondusSuffix(group.rows)}</span>
                  </h3>
                  <Button variant="ghost" taille="petit"
                    type="button"
                    onClick={() => toggleGroup(group.rows)}
                  >
                    {group.rows.every((r) => selected.has(r.id)) ? "Désélectionner" : "Sélectionner le groupe"}
                  </Button>
                </div>
              )}
              <div className={cn("grid", grilleCartes(styleCartes))}>
                {rapprocherCouples([...group.rows].sort((a, b) => comparerNoms(a.figurants, b.figurants)))
                  .map(renderTrombiCard)}
              </div>
            </div>
          ))}
          {filteredRows.length === 0 && (
            <p className="py-10 text-center text-text-muted">Aucun booking pour ce filtre.</p>
          )}
        </div>
      )}
    </div>
  );
}
