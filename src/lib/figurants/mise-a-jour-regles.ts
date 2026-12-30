// « Fiche mise à jour le… » sur les fiches profil (30/12/2026) — règles pures, sans import, pour être testées.
// Dit en un coup d'œil si les infos et les mensurations datent de la semaine dernière ou d'il y a deux ans.

const JOUR_MS = 86_400_000;

// Le jour (AAAA-MM-JJ) d'un instant, à Paris.
function jourParis(instant: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(instant);
}

// « aujourd'hui », « hier », « il y a 5 jours », « il y a 3 semaines », « il y a 7 mois », « il y a 2 ans ».
export function ilYA(jours: number): string {
  if (jours <= 0) return "aujourd'hui";
  if (jours === 1) return "hier";
  if (jours < 14) return `il y a ${jours} jours`;
  if (jours < 61) return `il y a ${Math.floor(jours / 7)} semaines`;
  if (jours < 730) return `il y a ${Math.floor(jours / 30.44)} mois`;
  return `il y a ${Math.floor(jours / 365.25)} ans`;
}

// « Fiche mise à jour le 12/11/2026 (il y a 7 semaines) » ; null si la date manque ou est illisible.
export function libelleMiseAJour(misAJourLe: string | null | undefined, maintenant: Date = new Date()): string | null {
  if (!misAJourLe) return null;
  const instant = new Date(misAJourLe);
  if (Number.isNaN(instant.getTime())) return null;
  const jour = jourParis(instant);
  const jours = Math.round((Date.parse(`${jourParis(maintenant)}T00:00:00Z`) - Date.parse(`${jour}T00:00:00Z`)) / JOUR_MS);
  const [a, m, j] = jour.split("-");
  return `Fiche mise à jour le ${j}/${m}/${a} (${ilYA(jours)})`;
}
