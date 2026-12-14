// Mise en feuille des trombis (14/12/2026, demandes de Loïc : 24 par feuille, de l'air sur les côtés, et « pourquoi
// autant d'espace vide en bas ? »). Une feuille paysage fait 1123 × 794 px. Les 8 colonnes prennent toute la largeur
// (8 × 132 px) ; la photo fait au plus 112 × 149 px, ce qui laisse 20 px entre deux photos. Ce qui reste en hauteur
// est rendu aux rangées (écart entre deux rangées), pour que la feuille soit remplie de haut en bas.
// Quand on coche des champs (une ligne de texte de plus par carte) ou qu'on trie (titres de groupe), la photo
// rétrécit juste ce qu'il faut pour garder 3 rangées, donc 24 profils. Si elle devait devenir trop petite, la feuille
// passe à 2 rangées plutôt que de couper celle du bas.

export type FormatTrombi = {
  lignes: number; // rangées de profils par feuille
  largeurPhoto: number;
  hauteurPhoto: number;
  ecart: number; // espace sous chaque rangée
};

export const LARGEUR_COLONNE_TROMBI = 132;
const PHOTO_MAX = 149; // 112 de large au format 3/4 : la largeur de la feuille n'en permet pas plus pour 8 colonnes
const PHOTO_MIN = 104; // en dessous, les visages deviennent trop petits : on passe à 2 rangées
const SOUS_PHOTO = 17; // nom sous la photo
const PAR_CHAMP = 11; // une ligne de texte en plus
const TITRE_GROUPE = 29; // pastille de groupe (17) et ses marges
const ECART_MIN = 12;
const ECART_MAX = 44;
// Hauteur libre sous l'en-tête des documents (mesurée sur le site : la grille commence à 106 px, la marge du bas à 762).
export const HAUTEUR_UTILE_TROMBI = 640;

export function formatTrombi({
  lignes,
  champs,
  groupes,
  supplement = 0,
  utile = HAUTEUR_UTILE_TROMBI,
}: {
  lignes: number;
  champs: number; // lignes de texte en plus du nom, par carte
  groupes: number; // titres de groupe sur la feuille la plus chargée
  supplement?: number; // hauteur en plus par carte (cases HMC, nom sur deux lignes…)
  utile?: number;
}): FormatTrombi {
  const texte = SOUS_PHOTO + PAR_CHAMP * champs + supplement;
  const reste = utile - TITRE_GROUPE * groupes;
  const hauteurPhoto = Math.min(PHOTO_MAX, Math.floor((reste - ECART_MIN * (lignes - 1)) / lignes) - texte);
  const carte = hauteurPhoto + texte;
  const ecart = Math.max(ECART_MIN, Math.min(ECART_MAX, Math.floor((reste - carte * lignes) / Math.max(1, lignes - 1))));
  return { lignes, largeurPhoto: Math.round(hauteurPhoto * 0.75), hauteurPhoto, ecart };
}

export const COLONNES_TROMBI = 8;

// Remplit les feuilles rangée par rangée (14/12/2026, choix de Loïc : « remplis les feuilles »). Un groupe (rôle,
// fonction, cachet…) commence toujours sur une nouvelle rangée, mais il n'attend plus la feuille suivante : il prend la
// rangée libre et continue sur la feuille d'après, où son titre est répété avec « (suite) ». L'ordre reçu n'est jamais
// modifié : on ne fait que couper.
export function remplirFeuilles<T>(items: T[], titre: (item: T) => string | null, lignes: number, colonnes = COLONNES_TROMBI): T[][] {
  const pages: T[][] = [];
  let page: T[] = [];
  let rangees = 0; // rangées terminées sur la feuille en cours
  let dansRangee = 0;
  for (let i = 0; i < items.length; i++) {
    const nouveauGroupe = i > 0 && titre(items[i]) !== titre(items[i - 1]);
    if (dansRangee > 0 && (nouveauGroupe || dansRangee === colonnes)) {
      rangees++;
      dansRangee = 0;
      if (rangees === lignes) {
        pages.push(page);
        page = [];
        rangees = 0;
      }
    }
    page.push(items[i]);
    dansRangee++;
  }
  if (page.length > 0) pages.push(page);
  return pages;
}

// Vrai pour une feuille dont le premier groupe a commencé sur la feuille d'avant.
export function suitesDeGroupe<T>(pages: T[][], titre: (item: T) => string | null): boolean[] {
  return pages.map((page, i) => {
    if (i === 0 || page.length === 0) return false;
    const avant = pages[i - 1];
    const t = titre(page[0]);
    return t !== null && avant.length > 0 && titre(avant[avant.length - 1]) === t;
  });
}

// Découpe en feuilles et choisit le format : 3 rangées si la photo reste assez grande, sinon 2.
// `paginer` reçoit le nombre de rangées et rend les feuilles (l'ordre des profils n'est jamais touché ici).
export function feuillesTrombi<T>(
  paginer: (lignes: number) => T[][],
  titre: (item: T) => string | null,
  { champs, supplement = 0, utile, lignesMax = 3 }: { champs: number; supplement?: number; utile?: number; lignesMax?: number }
): { pages: T[][]; format: FormatTrombi; suites: boolean[] } {
  for (let lignes = lignesMax; ; lignes--) {
    const pages = paginer(lignes);
    const groupes = Math.max(0, ...pages.map((page) => page.filter((item, i) => titre(item) !== null && (i === 0 || titre(item) !== titre(page[i - 1]))).length));
    const format = formatTrombi({ lignes, champs, groupes, supplement, utile });
    if (format.hauteurPhoto >= PHOTO_MIN || lignes <= 2) return { pages, format, suites: suitesDeGroupe(pages, titre) };
  }
}
