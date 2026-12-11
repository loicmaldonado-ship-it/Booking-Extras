// Journée montrée à l'arrivée sur l'aperçu du booking d'un lien : celle demandée si elle existe, sinon la prochaine
// journée de tournage (aujourd'hui compris), sinon la dernière.
export function journeeAffichee(dates: string[], demandee: string | undefined, aujourdhui: string): string | null {
  if (dates.length === 0) return null;
  if (demandee && dates.includes(demandee)) return demandee;
  const triees = [...dates].sort();
  return triees.find((d) => d >= aujourdhui) ?? triees[triees.length - 1];
}
