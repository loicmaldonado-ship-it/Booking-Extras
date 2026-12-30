// Photos à rafraîchir (30/12/2026, Loïc : « 1 3 4 tu peux les lancer ») : règles pures, sans base ni navigateur.
// Une fiche a des photos « de plus d'un an » quand la dernière a été AJOUTÉE il y a plus d'un an (on ne sait pas
// quand elle a été prise). Tout se passe sur la fiche du profil, une personne à la fois (Loïc, 30/12 : « juste sur la
// fiche ») : rien dans Bookings, rien dans la liste de la Base Profils.

export type EtatPhotos = { photos_maj_le: string | null; photos_demandees_le: string | null; refaites: boolean };

// Pas de nouvelle demande à la même personne avant ce délai.
export const DELAI_ENTRE_DEMANDES_JOURS = 30;

const dateFr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

function decaler(iso: string, { annees = 0, jours = 0 }: { annees?: number; jours?: number }): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() + annees);
  d.setUTCDate(d.getUTCDate() + jours);
  return d.toISOString().slice(0, 10);
}

// Une photo ajoutée AVANT ce jour a plus d'un an.
export function seuilPhotosAnciennes(aujourdhui: string): string {
  return decaler(aujourdhui, { annees: -1 });
}

export function photosAnciennes(etat: EtatPhotos | null, aujourdhui: string): boolean {
  return !!etat?.photos_maj_le && etat.photos_maj_le < seuilPhotosAnciennes(aujourdhui);
}

// Déjà demandé il y a moins de 30 jours (et pas refait depuis) : on ne redemande pas.
export function demandeRecente(etat: EtatPhotos | null, aujourdhui: string): boolean {
  if (!etat?.photos_demandees_le || etat.refaites) return false;
  return etat.photos_demandees_le > decaler(aujourdhui, { jours: -DELAI_ENTRE_DEMANDES_JOURS });
}

// Ce qu'on écrit sur la fiche. Le plus utile d'abord : refaites, puis demandées, puis anciennes.
export function phrasePhotos(etat: EtatPhotos | null, aujourdhui: string): string | null {
  if (!etat) return null;
  if (etat.refaites && etat.photos_maj_le) return `✨ Photos refaites le ${dateFr(etat.photos_maj_le)}`;
  const anciennes = photosAnciennes(etat, aujourdhui);
  if (etat.photos_demandees_le) {
    return `📷 Nouvelles photos demandées le ${dateFr(etat.photos_demandees_le)}${anciennes && etat.photos_maj_le ? ` (dernière photo : ${dateFr(etat.photos_maj_le)})` : ""}`;
  }
  if (anciennes && etat.photos_maj_le) return `📷 Photos de plus d'un an (dernière : ${dateFr(etat.photos_maj_le)})`;
  return null;
}

// La phrase qui demande les photos : dans le mail, et en tête de l'invitation « Crée ton compte » pour qui n'en a pas.
export function phraseDemandePhotos(anciennes: boolean): string {
  return anciennes
    ? "Les photos de votre fiche ont plus d'un an. Pour que nous puissions continuer à vous proposer des tournages, merci d'en ajouter de récentes."
    : "Pour que nous puissions continuer à vous proposer des tournages, merci d'ajouter des photos récentes à votre fiche.";
}

// Le mail envoyé à la personne (vouvoiement, comme tous les mails aux profils).
export function mailDemandePhotos(prenom: string, lien: string, anciennes: boolean, aUnCompte: boolean): { sujet: string; corps: string } {
  return {
    sujet: "Booking Extras — merci de mettre vos photos à jour",
    corps: [
      `Bonjour ${prenom},`,
      "",
      phraseDemandePhotos(anciennes),
      "",
      "Idéalement : un portrait de face et une photo en pied, sans filtre, sans lunettes de soleil, prises ces derniers mois.",
      "",
      aUnCompte ? "Connectez-vous à votre espace pour les ajouter :" : "Créez votre compte (gratuit) pour les ajouter : il suffit de choisir un mot de passe.",
      lien,
      "",
      "Merci, et à bientôt sur un tournage !",
      "L'équipe casting",
    ].join("\n"),
  };
}
