"use client";

import { useLayoutEffect, useRef } from "react";

// Chiffre du tableau de bord qui défile de 0 à sa valeur à l'ouverture, une seule fois par session (pas à chaque retour
// sur l'accueil). Le vrai nombre est rendu tout de suite ; seul l'affichage défile, sans rien changer d'autre.
const CLE = "tdb-chiffres-defiles";

export function ChiffreDefilant({ n }: { n: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || n <= 0) return;
    if (sessionStorage.getItem(CLE) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Marqué un peu plus tard : tous les chiffres de la page défilent ensemble cette fois-ci.
    const marque = window.setTimeout(() => sessionStorage.setItem(CLE, "1"), 1000);
    const duree = 700;
    const debut = performance.now();
    let image = 0;
    const pas = (t: number) => {
      const p = Math.min(1, (t - debut) / duree);
      el.textContent = String(Math.round(n * (1 - Math.pow(1 - p, 3))));
      if (p < 1) image = requestAnimationFrame(pas);
    };
    el.textContent = "0";
    image = requestAnimationFrame(pas);
    // Filet de sécurité : onglet en arrière-plan (pas d'images d'animation) → la vraie valeur s'affiche quand même.
    const fin = window.setTimeout(() => {
      cancelAnimationFrame(image);
      el.textContent = String(n);
    }, duree + 150);
    return () => {
      cancelAnimationFrame(image);
      window.clearTimeout(fin);
      el.textContent = String(n);
      window.clearTimeout(marque);
    };
  }, [n]);
  return (
    // key : si le nombre change (rechargement des données), un nouvel élément remplace celui dont le texte a défilé.
    <span key={n} ref={ref} className="tabular-nums">
      {n}
    </span>
  );
}
