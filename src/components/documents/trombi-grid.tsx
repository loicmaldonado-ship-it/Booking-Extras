import { nomComplet } from "@/lib/noms";
import { Fragment } from "react";
import Image from "@/components/ui/image";
import { pickPortrait, type FigurantPhotoWithUrl } from "@/lib/documents/data";
import { computeAge, type DocumentField } from "@/lib/documents/fields";
import type { TrombiItem } from "@/lib/documents/trombi";
import { libelleGroupe } from "@/lib/documents/trombi-compteurs";
import { LARGEUR_COLONNE_TROMBI, type FormatTrombi } from "@/components/documents/trombi-feuille";
import { EnTeteGroupeTrombi, CLASSE_GRILLE_TROMBI, CLASSE_PHOTO_TROMBI } from "@/components/documents/trombi-style";

export function TrombiGrid({
  items,
  selectedFields,
  photosByFigurant,
  projetId,
  format,
  suite = false,
  showHmc = false,
}: {
  items: TrombiItem[];
  selectedFields: Set<DocumentField>;
  photosByFigurant: Map<string, FigurantPhotoWithUrl[]>;
  projetId: string;
  format: FormatTrombi;
  suite?: boolean; // le premier groupe de la feuille a commencé sur la feuille d'avant
  showHmc?: boolean;
}) {
  return (
    <div className={CLASSE_GRILLE_TROMBI}>
      {items.map((item, index) => {
        const showHeader = item.headerLabel !== null && (index === 0 || item.headerLabel !== items[index - 1].headerLabel);
        const portrait = pickPortrait(photosByFigurant.get(item.booking.figurant.id), projetId);
        const age = computeAge(item.booking.figurant.date_naissance);
        const aboveLines = [
          selectedFields.has("fonction") && item.booking.fonction ? item.booking.fonction : null,
          selectedFields.has("age") && age !== null ? `${age} ans` : null,
          selectedFields.has("sexe") && item.booking.figurant.genre ? item.booking.figurant.genre : null,
          selectedFields.has("pronom") && item.booking.figurant.pronom ? item.booking.figurant.pronom : null,
        ].filter((l): l is string => !!l);

        return (
          <Fragment key={item.booking.id}>
            {showHeader && (
              <EnTeteGroupeTrombi>
                {libelleGroupe(item.headerLabel ?? "", item.groupCount)}
                {suite && index === 0 ? " (suite)" : ""}
              </EnTeteGroupeTrombi>
            )}
            <div className="flex flex-col items-center gap-0.5 text-center" style={{ width: LARGEUR_COLONNE_TROMBI, marginBottom: format.ecart }}>
              {aboveLines.length > 0 && (
                <div className="flex w-full flex-col leading-tight text-[8px] text-gray-600">
                  {aboveLines.map((line, i) => (
                    <span key={i} className="block w-full truncate">
                      {line}
                    </span>
                  ))}
                </div>
              )}
              <div className={`relative ${CLASSE_PHOTO_TROMBI}`} style={{ width: format.largeurPhoto, height: format.hauteurPhoto }}>
                {portrait?.url && (
                  <Image src={portrait.url} alt="" fill sizes="112px" className="object-cover" />
                )}
              </div>
              <span className="block w-full truncate text-[10px] font-medium leading-tight">
                {item.badge ? `${item.badge} ` : ""}
                {nomComplet(item.booking.figurant)}
              </span>
              {item.couple && (
                <span className="block w-full truncate text-[8px] font-semibold leading-tight text-black">👫 avec {item.couple}</span>
              )}
              {selectedFields.has("ville") && item.booking.figurant.ville && (
                <span className="block w-full truncate text-[8px] leading-tight text-gray-500">
                  {item.booking.figurant.ville}
                </span>
              )}
              {selectedFields.has("telephone") && item.booking.figurant.telephone && (
                <span className="block w-full truncate text-[8px] leading-tight text-gray-500">
                  {item.booking.figurant.telephone}
                </span>
              )}
              {selectedFields.has("email") && item.booking.figurant.email && (
                <span className="block w-full truncate text-[8px] leading-tight text-gray-500">
                  {item.booking.figurant.email}
                </span>
              )}
              {showHmc && (
                <div className="mt-0.5 flex gap-2 text-[8px] font-medium text-gray-700">
                  {["H", "M", "C"].map((label) => (
                    <span key={label} className="flex items-center gap-0.5">
                      <span className="inline-block h-2.5 w-2.5 border border-gray-500" />
                      {label}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </Fragment>
        );
      })}
    </div>
  );
}
