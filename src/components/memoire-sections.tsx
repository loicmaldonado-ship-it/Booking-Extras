"use client";

import { useEffect } from "react";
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
