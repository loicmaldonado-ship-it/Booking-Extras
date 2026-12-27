"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";

// Ordre qui change (numéro tapé sur une carte) : les blocs glissent de leur ancienne place à la nouvelle au lieu de
// sauter. Seulement quand ce sont les mêmes blocs dans un autre ordre : une recherche, un filtre, un ajout ou un
// retrait ne font rien bouger. Chaque bloc porte « data-glisse » avec son identifiant.
export function useGlissement(conteneur: RefObject<HTMLElement | null>, ids: string[]) {
  const places = useRef<Map<string, { x: number; y: number }>>(new Map());
  const ordre = useRef<string[]>([]);
  // Sans liste de dépendances : les places sont relevées à chaque affichage, pour partir des vraies positions même si
  // la page a changé entre-temps (fenêtre redimensionnée, rôle déplié).
  useLayoutEffect(() => {
    const el = conteneur.current;
    if (!el) return;
    const avant = places.current;
    const maintenant = new Map<string, { x: number; y: number }>();
    const blocs = Array.from(el.querySelectorAll<HTMLElement>(":scope > [data-glisse]"));
    for (const b of blocs) maintenant.set(b.dataset.glisse!, { x: b.offsetLeft, y: b.offsetTop });
    const ancien = ordre.current;
    const autreOrdre = ancien.length === ids.length && ancien.some((id, i) => id !== ids[i]);
    const memesBlocs = autreOrdre && [...ancien].sort().join(",") === [...ids].sort().join(",");
    if (memesBlocs && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      for (const b of blocs) {
        const a = avant.get(b.dataset.glisse!);
        const m = maintenant.get(b.dataset.glisse!);
        if (!a || !m || (a.x === m.x && a.y === m.y)) continue;
        b.animate([{ transform: `translate(${a.x - m.x}px, ${a.y - m.y}px)` }, { transform: "none" }], { duration: 320, easing: "ease-out" });
      }
    }
    places.current = maintenant;
    ordre.current = ids;
  });
}
