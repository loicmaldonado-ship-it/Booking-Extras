import localFont from "next/font/local";

// Polices pour le titre des projets (bandeau en haut de Bookings / Essayages / journée, intertitres par projet dans
// Annonces et Candidatures). Fichiers déjà dans le dépôt (ceux des affiches d'annonce), chargés seulement sur les
// pages qui s'en servent.
const bebasNeue = localFont({ src: "../../app/fonts/BebasNeue-400.ttf", preload: false, display: "swap" });
const playfair = localFont({ src: "../../app/fonts/PlayfairDisplay-700.ttf", preload: false, display: "swap" });
const archivoBlack = localFont({ src: "../../app/fonts/ArchivoBlack-400.ttf", preload: false, display: "swap" });
const raleway = localFont({ src: "../../app/fonts/Raleway-variable.ttf", weight: "100 900", preload: false, display: "swap" });

export const POLICES_TITRE = {
  bebas: {
    label: "Bebas Neue",
    description: "Affiche de cinéma, capitales serrées",
    famille: `${bebasNeue.className} uppercase tracking-wide`,
    grand: "text-6xl leading-[0.95]",
    moyen: "text-4xl leading-none",
  },
  playfair: {
    label: "Playfair Display",
    description: "Générique élégant, empattements contrastés",
    famille: playfair.className,
    grand: "text-5xl leading-tight",
    moyen: "text-3xl leading-tight",
  },
  archivo: {
    label: "Archivo Black",
    description: "Massive et franche, très publicitaire",
    famille: `${archivoBlack.className} tracking-tight`,
    grand: "text-5xl leading-tight",
    moyen: "text-3xl leading-tight",
  },
  raleway: {
    label: "Raleway Black",
    description: "La police du logo, en très gras",
    famille: `${raleway.className} font-black tracking-tight`,
    grand: "text-5xl leading-tight",
    moyen: "text-3xl leading-tight",
  },
} as const;

export type PoliceTitre = keyof typeof POLICES_TITRE;
export const POLICE_TITRE_DEFAUT: PoliceTitre = "bebas";

export function classeTitreProjet(taille: "grand" | "moyen", police: PoliceTitre = POLICE_TITRE_DEFAUT) {
  const p = POLICES_TITRE[police];
  return `${p.famille} ${p[taille]}`;
}
