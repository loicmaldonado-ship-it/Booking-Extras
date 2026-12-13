"use client";

import { useEffect, useSyncExternalStore } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { memoriserSection, sectionDe, urlAMemoriser } from "@/lib/memoire-sections";

// Mémorise la dernière page visitée de chaque section du menu (voir lib/memoire-sections.ts).
export function MemoireSections({ utilisateur, sections }: { utilisateur: string; sections: string[] }) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const cle = sections.join("|");
  useEffect(() => {
    const section = sectionDe(pathname ?? "", cle.split("|"));
    if (!section) return;
    const url = urlAMemoriser(pathname ?? "", search);
    if (url) memoriserSection(utilisateur, section, url);
  }, [pathname, search, utilisateur, cle]);
  return null;
}

// La mémoire des sections n'existe que dans le navigateur : le serveur écrit toujours l'adresse habituelle de chaque
// section. Le premier rendu du navigateur doit écrire exactement la même chose (sinon React signale un écart entre les
// deux pages) ; la mémoire n'est donc lue qu'une fois la page prise en main par le navigateur, au rendu suivant.
const pasAbonnement = () => () => {};
export function useMemoireSectionsLisible(): boolean {
  return useSyncExternalStore(pasAbonnement, () => true, () => false);
}
