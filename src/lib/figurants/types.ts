export type Civilite = "Mme" | "M." | "Autre";
export type Pronom = "Elle" | "Il" | "Iel";
export type Genre = "Femme" | "Homme" | "Non-binaire" | "Autre";
export type PhotoType = "portrait" | "pied" | "autre" | "selfie" | "tenue" | "vehicule" | "casting";

// Photothèque d'un compte : limite des ajouts depuis l'espace candidat·e
// et la fiche (au-delà, la fiche devient difficile à parcourir). Les photos
// envoyées avec une candidature ne sont jamais refusées : chaque annonce
// demande les siennes (voir candidature_photos).
export const MAX_PHOTOS_PAR_FIGURANT = 20;

export type Figurant = {
  id: string;
  civilite: Civilite | null;
  prenom: string;
  nom: string;
  pronom: Pronom | null;
  genre: Genre | null;
  email: string | null;
  telephone: string | null;
  ville: string | null;
  adresse: string | null;
  code_postal: string | null;
  date_naissance: string | null;
  commune_naissance: string | null;
  logement_france: string | null;
  token_disponibilite: string;
  taille_cm: number | null;
  poids_kg: number | null;
  pointure: number | null;
  tour_poitrine_cm: number | null;
  tour_taille_cm: number | null;
  tour_hanches_cm: number | null;
  tour_tete_cm: number | null;
  tour_cou_cm: number | null;
  jambes_ext_cm: number | null;
  jambes_int_cm: number | null;
  carrure_cm: number | null;
  veste: string | null;
  pantalon: string | null;
  gant: string | null;
  couleur_yeux: string | null;
  couleur_cheveux: string | null;
  compte_myrole: boolean;
  // Mail utilisé sur Myrole (peut différer du mail Booking Extras). Renseigné = a un compte Myrole (compte_myrole suit).
  email_myrole: string | null;
  // Position de l'adresse (calculée à la demande pour la carte et le ciblage par lieu).
  lat?: number | null;
  lng?: number | null;
  geo_cle?: string | null;
  acces_compte: boolean;
  confirme: boolean;
  temporaire: boolean;
  temporaire_projet_id: string | null;
  tags: string[];
  // Langues parlées, sports pratiqués, aptitudes particulières (voir src/lib/figurants/aptitudes.ts).
  langues: string[];
  sports: string[];
  aptitudes: string[];
  notes_internes: string | null;
  a_vehicule: boolean | null;
  vehicule_velo: boolean;
  vehicule_moto: boolean;
  vehicule_scooter: boolean;
  vehicule_voiture: boolean;
  vehicule_marque: string | null;
  last_seen_at: string | null;
  created_at: string;
  updated_at: string;
  est_comedien: boolean;
  // Profil sensible (10/12/2026) : son contact (email, téléphone, adresse, mail Myrole) n'est pas sur la fiche mais
  // dans une table réservée à quelques comptes (voir src/lib/figurants/sensibles.ts). Pas de compte sur le site.
  sensible?: boolean;
  // Calculé côté serveur pour le formulaire : profil sensible ouvert par un compte qui ne voit pas son contact.
  contact_reserve_masque?: boolean;
  // Figurant·e avec compte castée comme comédien·ne : équipes qui l'ont castée (sa fiche leur devient privée,
  // 07/12/2026). Différent de est_comedien (fiche comédien·ne sans compte, base privée d'une équipe).
  // Jamais envoyé au navigateur : seulement `comedien_de_mon_equipe`, calculé côté serveur.
  equipes_comedien?: string[] | null;
  comedien_de_mon_equipe?: boolean;
  // Venu·e par un lien de casting sans compte (base privée de la cheffe).
  cree_via_casting: boolean;
  agent_nom: string | null;
  agent_email: string | null;
  agent_telephone: string | null;
  agent_agence: string | null;
  tranche_age: string | null;
};

export type FigurantPhoto = {
  id: string;
  figurant_id: string;
  type: PhotoType;
  storage_path: string;
  prise_le: string | null;
  projet_id: string | null;
  created_at: string;
  url?: string;
  // Photos envoyées pour un casting : rattachées à l'entrée du rôle.
  casting_entry_id?: string | null;
  label?: string | null;
};

export type FigurantLien = {
  id: string;
  figurant_id: string;
  label: string;
  url: string;
  created_at: string;
};

// Labels fixes utilisés pour les liens gérés depuis l'espace personnel du
// candidat (figurant_liens) — un seul lien par label et par figurant.
export const LIEN_BANDE_DEMO = "Bande démo";
export const LIEN_INSTAGRAM = "Instagram";

export const CIVILITES: Civilite[] = ["Mme", "M.", "Autre"];
export const PRONOMS: Pronom[] = ["Elle", "Il", "Iel"];
export const GENRES: Genre[] = ["Femme", "Homme", "Non-binaire", "Autre"];
