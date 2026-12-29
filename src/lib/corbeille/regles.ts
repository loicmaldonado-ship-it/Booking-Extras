// Corbeille de 30 jours (29/12/2026) : règles pures, sans import, pour être testées telles quelles.

export const CORBEILLE_JOURS = 30;

export type GenreCorbeille = "role" | "journee" | "bookings" | "fiche";

// Emoji + mot : le genre n'est jamais dit par la seule couleur.
export const GENRES_CORBEILLE: Record<GenreCorbeille, { emoji: string; nom: string }> = {
  role: { emoji: "🎬", nom: "Rôle" },
  journee: { emoji: "📅", nom: "Journée" },
  bookings: { emoji: "📋", nom: "Retiré·es d'une journée" },
  fiche: { emoji: "👤", nom: "Fiche" },
};

export type ElementCorbeille = {
  id: string;
  genre: GenreCorbeille;
  titre: string;
  detail: string | null;
  supprimeLe: string;
  supprimePar: string | null;
};

const JOUR = 24 * 60 * 60 * 1000;

// Avant cette date, une copie est périmée : elle n'est plus montrée, et la tâche de nuit l'efface.
export function limiteCorbeille(maintenant: Date): string {
  return new Date(maintenant.getTime() - CORBEILLE_JOURS * JOUR).toISOString();
}

export function joursRestants(supprimeLe: string, maintenant: Date): number {
  const fin = new Date(supprimeLe).getTime() + CORBEILLE_JOURS * JOUR;
  return Math.max(0, Math.ceil((fin - maintenant.getTime()) / JOUR));
}

export function libelleReste(jours: number): string {
  if (jours <= 1) return "dernier jour pour restaurer";
  return `encore ${jours} jours pour restaurer`;
}

const pluriel = (n: number, un: string, plusieurs: string) => `${n} ${n > 1 ? plusieurs : un}`;

// « 2025-12-19 » → « 19/12/2025 ».
export function dateCourte(date: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : date;
}

// Titre et détail d'un retrait de journée : une personne par son nom, plusieurs par leur nombre.
export function titreRetrait(noms: string[], dates: string[]): { titre: string; detail: string | null } {
  const quand = dates.length === 1 ? `du ${dateCourte(dates[0])}` : `de ${dates.length} journées`;
  if (noms.length === 1) return { titre: `${noms[0]} — retiré·e ${quand}`, detail: null };
  const montres = noms.slice(0, 6).join(", ");
  return {
    titre: `${pluriel(noms.length, "personne retirée", "personnes retirées")} ${quand}`,
    detail: noms.length > 6 ? `${montres} et ${noms.length - 6} de plus` : montres,
  };
}

export type ResultatRestauration = { racines: number; lignes: number; laissees: number };

// Ce qui est dit après une restauration réussie.
export function messageRestauration(genre: GenreCorbeille, r: ResultatRestauration): string {
  const reste = r.laissees > 0 ? ` ${pluriel(r.laissees, "élément n'a pas pu revenir", "éléments n'ont pas pu revenir")} (déjà là, ou lié à quelque chose qui n'existe plus).` : "";
  if (genre === "bookings") return `♻️ ${pluriel(r.racines, "personne remise", "personnes remises")} dans la journée, avec statut, cachet et horaire.${reste}`;
  if (genre === "role") return `♻️ Rôle restauré avec ${pluriel(Math.max(0, r.lignes - 1), "élément", "éléments")} (profils, avis, vidéos).${reste}`;
  if (genre === "journee") return `♻️ Journée restaurée.${reste}`;
  return `♻️ Fiche restaurée dans la Base Profils.${reste}`;
}

// Ce qui est dit quand rien n'a pu revenir (la copie reste alors dans la corbeille).
export function messageEchec(genre: GenreCorbeille, cause: string): string {
  if (cause === "doublon") {
    if (genre === "role") return "Un rôle du même nom existe déjà sur ce projet : renomme-le, puis restaure.";
    if (genre === "journee") return "Une journée existe déjà à cette date : rien à restaurer.";
    if (genre === "bookings") return "Ces personnes sont déjà revenues dans la journée : rien à restaurer.";
    return "Cette fiche existe déjà dans la Base Profils.";
  }
  if (cause === "lien") return "Impossible de restaurer : ce qui allait avec (le projet, ou le profil) n'existe plus.";
  return "La restauration a échoué. Rien n'a été modifié ; réessaie.";
}

// La fonction de la base signale « rien n'a pu revenir » par ce message : « corbeille_rien:<cause> ».
export function causeEchec(message: string | null | undefined): string | null {
  const m = /corbeille_rien:(\w+)/.exec(message ?? "");
  return m ? m[1] : null;
}
