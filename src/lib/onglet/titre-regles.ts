// Titre de l'onglet du navigateur (30/12/2026, Loïc : « Fais les six ») — règles pures, sans import, pour être testées.
// 1. Chaque page dit où l'on est (« Bookings · HG · 19/12 ») au lieu de « Booking Extras » partout.
// 2. Le nombre de notifications « À faire » non lues passe devant : « (3) Bookings · HG · 19/12 ».

export const TITRE_MAX = 70;

// Morceaux du titre, du plus général au plus précis ; les vides sautent, les espaces en trop aussi.
export function titrePage(...morceaux: (string | null | undefined)[]): string {
  return morceaux
    .map((m) => (m ?? "").replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join(" · ")
    .slice(0, TITRE_MAX);
}

// « 19/12 » à partir de « 2026-12-19 » (rien si la date est mal écrite).
export function jourCourt(dateIso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateIso ?? "");
  return m ? `${m[3]}/${m[2]}` : "";
}

// Ce que l'onglet doit afficher : le titre de la page s'il y en a un, sinon celui du site ; le compteur devant.
export function titreAffiche(base: string, titre: string | null, compteur: number): string {
  const texte = titre && titre.trim() ? titre.trim() : base;
  const n = Number.isFinite(compteur) ? Math.max(0, Math.floor(compteur)) : 0;
  if (n === 0) return texte;
  return `(${n > 99 ? "99+" : n}) ${texte}`;
}
