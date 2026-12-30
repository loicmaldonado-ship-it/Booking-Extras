// Bouton « 📍 Aujourd'hui » des journées d'un projet (30/12/2026) — règle pure, sans import, pour être testée.
// La journée du jour si elle existe ; sinon la prochaine à venir ; sinon rien (tournage terminé).
export function journeeDuJour<T extends { date: string }>(journees: readonly T[], aujourdhui: string): { journee: T; exact: boolean } | null {
  const jour = aujourdhui.slice(0, 10);
  let prochaine: T | null = null;
  for (const j of journees) {
    const d = j.date.slice(0, 10);
    if (d === jour) return { journee: j, exact: true };
    if (d > jour && (prochaine === null || d < prochaine.date.slice(0, 10))) prochaine = j;
  }
  return prochaine ? { journee: prochaine, exact: false } : null;
}
