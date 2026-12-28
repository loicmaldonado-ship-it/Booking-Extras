import { STATUTS, statutTone, type BookingStatut } from "@/lib/bookings/types";
import type { Genre } from "@/lib/figurants/types";
import { formatDateShort, formatDateLong } from "@/lib/format-date";

// En casting, "Proposé" / "PER (pas encore de réponse)" ne veulent rien
// dire — ce qui compte c'est où en est la personne : rien envoyé, envoyé
// mais pas encore relu par le staff, ou relu et complet. Mêmes valeurs de
// statut que les bookings (partagées en base), juste relabellisées pour ce
// contexte. "À traiter" se met tout seul dès que le candidat a tout envoyé
// (voir finalizeCastingUpload) — jamais "Complet" directement, ça reste un
// choix du staff une fois le contenu relu.
const CASTING_STATUT_OVERRIDES: Partial<Record<BookingStatut, { label: string; tone?: "default" | "coral" | "turquoise" | "yellow" | "danger" }>> = {
  proposé: { label: "Incomplet" },
  envoyé: { label: "À traiter", tone: "yellow" },
  attente_validation: { label: "Complet" },
};

// « Attente de selftape » (15/12/2026) : statut du casting seulement, placé juste après « Incomplet ». Il n'existe
// pas dans les Bookings (seuls les profils « Validé » partent en booking).
export const CASTING_SEUL_STATUTS: (typeof STATUTS)[number][] = [
  { value: "attente_selftape", label: "Attente de selftape", tone: "violet" },
];

export const CASTING_STATUTS = STATUTS.flatMap((s) => {
  const override = CASTING_STATUT_OVERRIDES[s.value];
  const statut = override ? { ...s, label: override.label, tone: override.tone ?? s.tone } : s;
  return s.value === "proposé" ? [statut, ...CASTING_SEUL_STATUTS] : [statut];
});

export function castingStatutLabel(v: BookingStatut): string {
  return CASTING_STATUTS.find((s) => s.value === v)?.label ?? v;
}

// Couleur du déroulant de statut d'une carte : celle des Bookings, sauf pour les statuts propres au casting
// (« Attente de selftape » violet).
export function castingStatutTone(v: BookingStatut): string {
  return CASTING_SEUL_STATUTS.find((s) => s.value === v)?.tone ?? statutTone(v);
}

// Libellé autonome (badge, en-tête de rôle) — date unique inchangée, sinon
// "Du X au Y" pour une période encore approximative (tournage pas encore
// calé sur un jour précis).
export function formatTournageLabel(debut: string | null, fin: string | null): string | null {
  if (!debut) return null;
  if (fin && fin !== debut) return `Du ${formatDateShort(debut)} au ${formatDateShort(fin)}`;
  return formatDateLong(debut);
}

// Membre de phrase ("tournage {clause}") pour les mails — mêmes deux cas,
// raccordé grammaticalement ("le" / "entre... et...").
export function formatTournageClause(debut: string | null, fin: string | null): string {
  if (!debut) return "";
  if (fin && fin !== debut) return `entre le ${formatDateShort(debut)} et le ${formatDateShort(fin)}`;
  return `le ${formatDateLong(debut)}`;
}

export type CategorieCachet = "role" | "silhouette" | "doublure";

export const CATEGORIE_CACHET_LABELS: Record<CategorieCachet, string> = {
  role: "Rôle",
  silhouette: "Silhouette",
  doublure: "Doublure",
};

// Mode de casting par défaut du rôle — indicatif seulement : les deux
// façons d'envoyer une sélection (lien selftape par mail, ou planning
// présentiel) restent toujours disponibles depuis la page, pour basculer
// au cas par cas si une personne prévue en présentiel ne peut finalement
// pas se déplacer.
export type CastingMode = "presentiel" | "selftape";

export const CASTING_MODE_LABELS: Record<CastingMode, string> = {
  presentiel: "Présentiel",
  selftape: "Selftape",
};

export type CastingRole = {
  id: string;
  projet_id: string;
  nom: string;
  date_tournage: string | null;
  date_tournage_fin: string | null;
  date_limite_envoi: string | null;
  categorie_cachet: CategorieCachet;
  ordre: number;
  mode: CastingMode;
  nb_videos: number;
  photo_labels: string[];
  demande_bande_demo: boolean;
  message_corps: string | null;
  visible_partage: boolean;
  pdf_storage_path: string | null;
  pdf_filename: string | null;
  created_at: string;
  // Lien rapide (public) : /casting/rejoindre/<public_token>.
  public_token: string;
  lien_public_actif: boolean;
  // Questions oui / non posées sur la page d'envoi.
  questions: string[];
  // Onglet de casting dans lequel le rôle est rangé (null = aucun).
  onglet_id: string | null;
  // Lien agent : rôle ouvert aux agents + fiche breakdown qu'ils voient.
  ouvert_agents: boolean;
  agents_description: string | null;
  agents_age: string | null;
  agents_sequence: string | null;
  agents_repliques: string | null;
};

export type CastingAgent = {
  id: string;
  projet_id: string;
  nom: string;
  agence: string | null;
  email: string | null;
  token: string;
  actif: boolean;
  afficher_repliques: boolean;
  // Agent de la base commune auquel ce lien est rattaché.
  agent_id: string | null;
  // Dernier envoi du lien par email (envoi groupé).
  dernier_envoi_le: string | null;
  created_at: string;
};

export type PropositionAgent = {
  id: string;
  projet_id: string;
  agent_id: string;
  role_id: string;
  prenom: string;
  nom: string;
  age: string | null;
  taille: string | null;
  lien_page: string | null;
  lien_bande_demo: string | null;
  note: string | null;
  photos: string[];
  statut: "en_attente" | "acceptee" | "refusee";
  entry_id: string | null;
  created_at: string;
  traite_le: string | null;
};

export type CastingOnglet = { id: string; projet_id: string; nom: string; ordre: number };

export type ReponseCasting = { question: string; reponse: "oui" | "non"; precision?: string | null };

export type CastingEntry = {
  id: string;
  projet_id: string;
  role_id: string;
  figurant_id: string;
  booking_id: string | null;
  candidature_id: string | null;
  request_token: string;
  video_storage_paths: string[];
  video_labels: string[];
  requested_at: string;
  submitted_at: string | null;
  // Rappel de selftape (16/12/2026) : date limite repoussée pour cette personne, dernier rappel et nombre de rappels.
  date_limite_perso?: string | null;
  rappel_selftape_le?: string | null;
  rappels_selftape?: number;
  statut: BookingStatut;
  mode: CastingMode;
  notes: string | null;
  visible_partage: boolean;
  reponses: ReponseCasting[];
  photo_vignette_id: string | null;
  // Médias retirés du lien réal : « p:<id photo> » ou « v:<chemin vidéo> ».
  medias_masques: string[];
  // Ids des photos qu'on ne veut pas dans les documents du casting.
  photos_exclues_docs: string[];
  // Ordre des photos choisi par l'équipe (ids) ; vide = ordre habituel. Voir ordonnerPhotos (reel-affichage.ts).
  ordre_photos?: string[] | null;
  // Couple : « Prénom NOM » du ou de la partenaire avec qui la personne a postulé sur ce projet.
  partenaire?: string | null;
  // Sa fiche (id), pour montrer ses photos à côté (« 📷 Ses photos »).
  partenaire_id?: string | null;
  // Son prénom, son nom, sa ville : pour ouvrir son aperçu sur place depuis la carte.
  partenaire_fiche?: { prenom: string; nom: string; ville: string | null } | null;
  // Comédien·ne privé·e à une autre équipe : la personne connectée voit la carte (projet partagé) mais ne peut pas lui
  // écrire (le serveur refuse). Posé par la page Casting, jamais sur les liens de partage.
  hors_equipe?: boolean;
  figurants: {
    prenom: string;
    nom: string;
    email: string | null;
    telephone: string | null;
    adresse: string | null;
    code_postal: string | null;
    ville: string | null;
    // Langues parlées (sur le lien réal seulement si la case est cochée).
    langues?: string[] | null;
    genre: Genre | null;
    date_naissance: string | null;
    a_vehicule: boolean | null;
    vehicule_velo: boolean;
    vehicule_moto: boolean;
    vehicule_scooter: boolean;
    vehicule_voiture: boolean;
    compte_myrole: boolean;
    est_comedien: boolean;
    agent_nom: string | null;
    agent_email: string | null;
    agent_telephone: string | null;
    agent_agence: string | null;
    taille_cm: number | null;
    poids_kg: number | null;
    pointure: number | null;
    veste: string | null;
    pantalon: string | null;
    // Liens de la fiche (bande démo, page de l'agence…), montrés sur la carte du Casting.
    figurant_liens?: { label: string; url: string }[];
  } | null;
};
