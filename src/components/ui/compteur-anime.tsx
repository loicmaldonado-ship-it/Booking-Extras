"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";

// Nombre d'un onglet qui « saute » quand il change ; quand il augmente, un « +N » s'envole en plus (tri des
// candidatures : on voit où le profil vient d'arriver). Le nombre lui-même porte l'information ; l'animation ne fait
// que l'accompagner.
export function CompteurAnime({ n, className }: { n: number; className?: string }) {
  const [precedent, setPrecedent] = useState(n);
  const [saut, setSaut] = useState<{ cle: number; ecart: number; fini?: boolean } | null>(null);
  if (n !== precedent) {
    setPrecedent(n);
    setSaut((s) => ({ cle: (s?.cle ?? 0) + 1, ecart: n - precedent, fini: n < precedent }));
  }
  return (
    <span className={cn("relative", className)}>
      <span key={saut?.cle ?? 0} className={saut ? "compteur-saut" : undefined}>
        {n}
      </span>
      {saut && !saut.fini && (
        <span
          key={`plus-${saut.cle}`}
          aria-hidden="true"
          onAnimationEnd={() => setSaut((s) => (s ? { ...s, fini: true } : s))}
          className="plus-un pointer-events-none absolute -top-4 left-1/2 text-xs font-bold text-text"
        >
          +{saut.ecart}
        </span>
      )}
    </span>
  );
}
