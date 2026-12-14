import type { ReactNode } from "react";

// Forme commune des trombis (14/12/2026, demande de Loïc : « la même chose pour les trombis », sans toucher au tri).
// Seule la présentation change : mêmes tailles de photo, même encombrement des titres de groupe (22 px), donc même
// nombre de profils par page et même ordre qu'avant. Pas d'allure de tableau (« trop Excel, ça m'angoisse »).

// Titre d'un groupe (fonction, cachet, rôle, créneau…) : pastille noire arrondie suivie d'un filet clair.
export function EnTeteGroupeTrombi({ children }: { children: ReactNode }) {
  return (
    <div className="mt-1 flex h-[18px] w-full items-center gap-2 first:mt-0">
      <span className="max-w-full truncate rounded-full bg-black px-2.5 text-[10px] font-bold leading-[18px] text-white">{children}</span>
      <span className="h-px min-w-4 flex-1 bg-gray-300" />
    </div>
  );
}

// Cadre de la photo : coins bien arrondis, fond clair le temps que la photo arrive.
export const CLASSE_PHOTO_TROMBI = "overflow-hidden rounded-[10px] bg-gray-100";

// Nom sous la photo : noir franc et gras (il était gris moyen).
export const CLASSE_NOM_TROMBI = "text-[10px] font-bold leading-tight text-black";
