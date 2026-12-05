import localFont from "next/font/local";

// Polices pour le titre des projets (bandeau en haut de Bookings / Essayages / journée). Fichiers déjà dans le dépôt
// (ceux des affiches d'annonce), chargés seulement sur les pages qui s'en servent.
const bebasNeue = localFont({ src: "../../app/fonts/BebasNeue-400.ttf", preload: false, display: "swap" });
const playfair = localFont({ src: "../../app/fonts/PlayfairDisplay-700.ttf", preload: false, display: "swap" });
const archivoBlack = localFont({ src: "../../app/fonts/ArchivoBlack-400.ttf", preload: false, display: "swap" });
const raleway = localFont({ src: "../../app/fonts/Raleway-variable.ttf", weight: "100 900", preload: false, display: "swap" });

export const POLICES_TITRE = {
  bebas: { label: "Bebas Neue", description: "Affiche de cinéma, capitales serrées", className: `${bebasNeue.className} uppercase tracking-wide text-6xl leading-[0.95]` },
  playfair: { label: "Playfair Display", description: "Générique élégant, empattements contrastés", className: `${playfair.className} text-5xl leading-tight` },
  archivo: { label: "Archivo Black", description: "Massive et franche, très publicitaire", className: `${archivoBlack.className} text-5xl leading-tight tracking-tight` },
  raleway: { label: "Raleway Black", description: "La police du logo, en très gras", className: `${raleway.className} font-black text-5xl leading-tight tracking-tight` },
} as const;

export type PoliceTitre = keyof typeof POLICES_TITRE;
export const POLICE_TITRE_DEFAUT: PoliceTitre = "bebas";
