import type { Cachet } from "@/lib/candidatures/types";

export type AnnonceStatut = "ouverte" | "fermée";

export type Annonce = {
  id: string;
  projet_id: string;
  // Rôle de casting lié : proposé directement à l'envoi en casting depuis les candidatures.
  casting_role_id?: string | null;
  titre: string;
  date_recherchee: string | null;
  lieu: string | null;
  statut: AnnonceStatut;
  // Masquée (false) : invisible côté public, lien « pas encore en ligne ». Les nouvelles annonces naissent masquées.
  en_ligne: boolean;
  // VIP : ouverte, mais absente des listes publiques (accueil, espace candidat·es) — on postule seulement avec le lien.
  vip: boolean;
  description: string | null;
  public_token: string;
  ouverte_mineurs: boolean;
  bande_demo_obligatoire: boolean;
  // Mail utilisé dans Myrole obligatoire pour postuler (sinon facultatif, proposé aux annonces figurant·es / silhouettes).
  myrole_obligatoire: boolean;
  // Le formulaire demande le véhicule (type, marque, photo) ; sinon rien sur le véhicule, ni question ni photo.
  demande_vehicule: boolean;
  // Ciblage par lieu (figurant·es / silhouettes) : les candidatures à plus de `lieu_decor_rayon_km` du décor reçoivent une alerte.
  ciblage_lieu: boolean;
  lieu_decor: string | null;
  lieu_decor_lat: number | null;
  lieu_decor_lng: number | null;
  lieu_decor_rayon_km: number;
  limite_candidatures: number | null;
  // Candidat·es cochant leurs indispos sur un calendrier (période de tournage).
  dispos_par_calendrier: boolean;
  types_cachet: Cachet[];
  // Style de l'affiche, null = style d'origine (voir affiche.ts)
  affiche_couleur: string | null;
  affiche_police: string | null;
  affiche_couleur_titre: string | null;
  affiche_police_corps: string | null;
  affiche_couleur_corps: string | null;
  affiche_taille_corps: string | null;
  created_at: string;
  updated_at: string;
};

export type AnnonceAvecProjet = Annonce & {
  projets: {
    nom: string;
    confidentiel: boolean;
    nom_code: string | null;
    signature: string | null;
    annonce_photo_storage_path: string | null;
  } | null;
};
