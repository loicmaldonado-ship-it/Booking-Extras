import type { ReactNode } from "react";

// Forme commune des trombis (14/12/2026, demandes de Loïc) :
// - 24 profils par feuille, dans le Casting comme dans Bookings : 8 par ligne, 3 lignes, avec de l'air sur les côtés
//   et en bas « pour que ce soit propre » ;
// - les photos dans la forme des cartes du site (feuille : deux grands coins, deux petits, en diagonale) ;
// - pas d'allure de tableau (« trop Excel, ça m'angoisse »).
// L'ordre des profils et les règles de tri ne sont pas touchés : seuls la forme et le nombre par feuille changent.


// Grille d'une feuille : exactement 8 colonnes, centrée dans la feuille. Le découpage en pages
// (remplirFeuilles, dans trombi-feuille.ts) compte ses rangées sur ce même nombre de colonnes.
// Les écarts viennent du format de la feuille (trombi-feuille.ts) : colonnes de 132 px, donc au moins 20 px entre deux
// photos (« centre plus, que ce soit pas tout collé »), et un espace sous chaque rangée qui remplit la feuille.
export const CLASSE_GRILLE_TROMBI = "mx-auto grid w-fit grid-cols-8 justify-items-center";

// Titre d'un groupe (fonction, cachet, rôle, créneau…) : pastille noire arrondie suivie d'un filet clair.
// Il occupe toute la largeur de la grille (ou de la ligne, dans une liste qui s'enroule).
export function EnTeteGroupeTrombi({ children }: { children: ReactNode }) {
  return (
    <div className="col-span-full mb-2 mt-1 flex h-[17px] w-full items-center gap-2 justify-self-stretch">
      <span className="max-w-full truncate rounded-full bg-black px-2.5 text-[10px] font-bold leading-[17px] text-white">{children}</span>
      <span className="h-px min-w-4 flex-1 bg-gray-300" />
    </div>
  );
}

// Cadre de la photo : la forme des cartes du site. Rayon écrit en toutes lettres : sur une feuille de document, la
// règle automatique des cadres du site ne s'applique pas (ni à l'impression ni dans le PDF).
export const CLASSE_PHOTO_TROMBI = "overflow-hidden rounded-[24px_9px_24px_9px] bg-gray-100";

// Nom sous la photo, quand il peut passer à la ligne : noir franc et gras.
export const CLASSE_NOM_TROMBI = "text-[10px] font-bold leading-tight text-black";
