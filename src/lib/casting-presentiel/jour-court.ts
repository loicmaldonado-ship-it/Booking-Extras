// « jeu. 17/12 » : court, pour les cartes et les filtres du Casting.
export function jourCourt(date: string): string {
  const t = new Date(`${date}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "short", day: "2-digit", month: "2-digit" });
  return t.charAt(0).toUpperCase() + t.slice(1);
}
