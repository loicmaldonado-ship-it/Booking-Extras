// Tableau de bord (10/12/2026) : tournages avec leur date en gros (les cartes de projet viennent de la page Projets).
// Calculé ici, sans accès à la base, pour être testé.
const JOURS = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

// Date d'une journée en trois morceaux, pour la tuile « calendrier » : jeu. / 12 / déc.
export function tuileDate(date: string): { jourSemaine: string; jour: string; mois: string } {
  const d = new Date(date.slice(0, 10) + "T12:00:00Z");
  return { jourSemaine: JOURS[d.getUTCDay()], jour: String(d.getUTCDate()), mois: MOIS[d.getUTCMonth()] };
}

// « aujourd'hui », « demain », « dans 5 jours » : l'échéance en toutes lettres.
export function dansCombien(date: string, aujourdhui: string): string {
  const j = Math.round((Date.parse(date.slice(0, 10) + "T00:00:00Z") - Date.parse(aujourdhui + "T00:00:00Z")) / 86_400_000);
  if (j <= 0) return "aujourd’hui";
  if (j === 1) return "demain";
  return `dans ${j} jours`;
}
