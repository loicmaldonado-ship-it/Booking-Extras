// Propositions de tenues : types et règles partagés (écran équipe, lien costume, page de dépôt de la personne).

export type StatutPhotoTenue = "a_voir" | "validee" | "a_revoir";

export type PhotoTenue = {
  id: string;
  url: string | null;
  legende: string | null;
  statut: StatutPhotoTenue;
  avis: string | null;
  avis_par: string | null;
  created_at: string;
};

export type MessageTenue = {
  id: string;
  auteur: "figurant" | "costume" | "equipe";
  nom: string | null;
  corps: string;
  created_at: string;
};

export type DemandeTenue = {
  id: string;
  figurant_id: string;
  prenom: string;
  nom: string;
  date: string;
  minimum: number;
  consigne: string | null;
  close: boolean;
  envoyee_le: string | null;
  photos: PhotoTenue[];
  messages: MessageTenue[];
  // La personne ne vient plus ce jour-là (annulée, désistée, retirée) : libellé à afficher, sinon null.
  sortie?: string | null;
  // Pour joindre vite la personne (lien costume, si le lien montre les contacts) ; jamais pour quelqu'un qui ne vient plus.
  telephone?: string | null;
  email?: string | null;
};

export type ImageMoodboard = { id: string; url: string | null; date: string | null };

export const MINIMUM_DEFAUT = 3;
export const PHOTOS_MAX = 15;

export function consigneDefaut(minimum = MINIMUM_DEFAUT): string {
  return `Pour ta journée de tournage, merci de nous faire des propositions de tenues : ${minimum} minimum, en photo, en suivant le moodboard joint.`;
}

// Où en est une demande, du point de vue de l'équipe.
export type EtatDemande = "attente" | "incomplet" | "a_regarder" | "a_revoir" | "validee";

export function etatDemande(d: Pick<DemandeTenue, "photos" | "minimum">): EtatDemande {
  const nb = d.photos.length;
  if (nb === 0) return "attente";
  if (d.photos.some((p) => p.statut === "a_revoir")) return "a_revoir";
  if (d.photos.filter((p) => p.statut === "validee").length >= d.minimum) return "validee";
  if (nb < d.minimum) return "incomplet";
  return "a_regarder";
}

export const ETAT_LIBELLE: Record<EtatDemande, string> = {
  attente: "En attente de photos",
  incomplet: "Incomplet",
  a_regarder: "À regarder",
  a_revoir: "⚠️ À revoir",
  validee: "✅ Validé",
};

export const ETAT_TON: Record<EtatDemande, "default" | "yellow" | "coral" | "danger" | "turquoise"> = {
  attente: "default",
  incomplet: "yellow",
  a_regarder: "coral",
  a_revoir: "danger",
  validee: "turquoise",
};

export const STATUT_PHOTO_LIBELLE: Record<StatutPhotoTenue, string> = {
  a_voir: "À regarder",
  validee: "Validée",
  a_revoir: "À revoir",
};
