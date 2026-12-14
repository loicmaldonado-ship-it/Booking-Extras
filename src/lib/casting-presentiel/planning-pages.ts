// Mise en pages du planning du casting présentiel (14/12/2026, demande de Loïc : « plus lisible, une belle forme,
// et une case Notes »). Chaque feuille A4 a une hauteur fixe : on répartit les créneaux sur les feuilles d'après la
// hauteur de leurs lignes, pour qu'aucun profil ne soit coupé ni perdu à l'impression ou dans le PDF.

export type BlocPlanning<T> = {
  cle: string;
  lignes: T[];
};

export type BlocPagine<T> = BlocPlanning<T> & {
  // Le créneau a commencé sur la feuille précédente : son titre porte « (suite) ».
  suite: boolean;
};

export type Mesures = {
  // Place disponible pour les créneaux sur la première feuille (grand en-tête) et sur les suivantes.
  premiere: number;
  suivantes: number;
  // Hauteur d'une ligne de profil, d'un créneau vide, et de l'espace entre deux créneaux.
  ligne: number;
  vide: number;
  entre: number;
};

export function paginerPlanning<T>(blocs: BlocPlanning<T>[], m: Mesures): BlocPagine<T>[][] {
  const pages: BlocPagine<T>[][] = [[]];
  let reste = m.premiere;
  const nouvellePage = () => {
    pages.push([]);
    reste = m.suivantes;
  };
  const page = () => pages[pages.length - 1];

  for (const bloc of blocs) {
    const ecart = () => (page().length > 0 ? m.entre : 0);
    if (bloc.lignes.length === 0) {
      if (reste < ecart() + m.vide && page().length > 0) nouvellePage();
      reste -= ecart() + m.vide;
      page().push({ cle: bloc.cle, lignes: [], suite: false });
      continue;
    }
    let debut = 0;
    while (debut < bloc.lignes.length) {
      // Au moins une ligne doit tenir ; sinon le créneau passe à la feuille suivante (jamais de feuille vide en boucle).
      let place = Math.floor((reste - ecart()) / m.ligne);
      if (place < 1) {
        if (page().length === 0) place = 1;
        else {
          nouvellePage();
          continue;
        }
      }
      const tranche = bloc.lignes.slice(debut, debut + place);
      reste -= ecart() + tranche.length * m.ligne;
      page().push({ cle: bloc.cle, lignes: tranche, suite: debut > 0 });
      debut += tranche.length;
    }
  }
  return pages[0].length === 0 ? [] : pages;
}

// « 10:00 » à partir de « 10:00:00 ».
export function heureCourte(h: string): string {
  return h.slice(0, 5);
}
