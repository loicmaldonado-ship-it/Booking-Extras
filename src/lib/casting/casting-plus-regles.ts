// Petites règles du Casting (30/12/2026) — pures, sans import, pour être testées telles quelles.

const jourCourt = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

// --- Disponibilité aux dates du rôle : les jours où la personne s'est déclarée indisponible pendant le tournage.
export function indisposDuRole(indispos: readonly string[], debut: string | null, fin: string | null): string[] {
  if (!debut) return [];
  const dernier = fin && fin > debut ? fin : debut;
  return Array.from(new Set(indispos.filter((d) => d >= debut && d <= dernier))).sort();
}

// « Indisponible le 14/01 », « Indisponible le 14/01 et le 15/01 », « Indisponible 5 jours du tournage (14/01, 15/01, 16/01…) ».
export function phraseIndispo(dates: readonly string[]): string {
  if (dates.length === 0) return "";
  if (dates.length === 1) return `Indisponible le ${jourCourt(dates[0])}`;
  if (dates.length <= 3) {
    const jours = dates.map((d) => `le ${jourCourt(d)}`);
    return `Indisponible ${jours.slice(0, -1).join(", ")} et ${jours[jours.length - 1]}`;
  }
  return `Indisponible ${dates.length} jours du tournage (${dates.slice(0, 3).map(jourCourt).join(", ")}…)`;
}

// --- Qui a ouvert le lien réal : la visite la plus récente d'abord.
export type Ouverture = { prenom: string; role: string; derniereVue: string };

// Heure de Paris, « 30/12 à 14 h 05 ».
export function momentParis(iso: string): string {
  const morceaux = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date(iso));
  const de = (type: string) => morceaux.find((m) => m.type === type)?.value ?? "";
  return `${de("day")}/${de("month")} à ${Number(de("hour"))} h ${de("minute")}`;
}

export function phraseOuvertures(ouvertures: readonly Ouverture[], max = 3): string {
  if (ouvertures.length === 0) return "Personne ne l'a encore ouvert";
  const tries = [...ouvertures].sort((a, b) => b.derniereVue.localeCompare(a.derniereVue));
  const qui = tries.slice(0, max).map((o) => `${o.prenom}${o.role ? ` (${o.role})` : ""} le ${momentParis(o.derniereVue)}`);
  const reste = tries.length - max;
  return `Ouvert par ${qui.join(" · ")}${reste > 0 ? ` · et ${reste} autre${reste > 1 ? "s" : ""}` : ""}`;
}

// --- Comparer côte à côte : de 2 à 4 profils cochés.
export const COMPARER_MIN = 2;
export const COMPARER_MAX = 4;
export function peutComparer(nombre: number): boolean {
  return nombre >= COMPARER_MIN && nombre <= COMPARER_MAX;
}
