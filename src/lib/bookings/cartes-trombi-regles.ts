// Vue Trombinoscope d'une journée : trois styles de cartes, au choix de chacun·e (30/12/2026).
// Règles pures, sans import : testées telles quelles.

export type StyleCartes = "actuelles" | "portrait" | "visages";

export const STYLES_CARTES: { value: StyleCartes; label: string; aide: string }[] = [
  { value: "actuelles", label: "Classiques", aide: "Photo carrée, tout sur la carte" },
  { value: "portrait", label: "Portrait", aide: "Photo en grand, cartes de même hauteur" },
  { value: "visages", label: "Visages", aide: "Tout le monde sur un écran : 8 par ligne, pour les grosses journées" },
];

// Clé du navigateur où le choix est retenu (par personne et par appareil, rien en base).
export const MEMOIRE_STYLE_CARTES = "bookings:cartes-trombi";

// Ce qui est lu dans le navigateur : une valeur inconnue ou absente retombe sur les cartes classiques.
export function styleCartesLu(valeur: string | null | undefined): StyleCartes {
  return valeur === "portrait" || valeur === "visages" ? valeur : "actuelles";
}

// Colonnes de la grille. Les réglages téléphone restent ceux d'avant pour les cartes classiques.
export function grilleCartes(style: StyleCartes): string {
  if (style === "visages") return "grid-cols-3 items-stretch gap-2.5 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8";
  if (style === "portrait") return "grid-cols-2 items-stretch gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5";
  return "grid-cols-2 items-start gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5";
}
