"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";

// Bascule à deux ou trois choix (Mail / Texto, genre…) : le fond du choix actif glisse de l'ancien choix au nouveau au
// lieu de sauter (animations, sixième série). La boîte porte la classe « bascule » ; le choix actif est celui qui a
// aria-pressed ou aria-selected à « true ». Le fond qui glisse n'existe que le temps du trajet : avant et après, c'est
// le bouton lui-même qui porte sa couleur, et son texte dit toujours le choix.
//
// « memoire » : nom de la bascule quand son choix recharge l'écran (le genre, dans la recherche de la Base Profils :
// le formulaire est reconstruit à chaque recherche). Le dernier choix est alors gardé quelques secondes hors du
// composant, pour que le fond parte bien de l'ancien bouton.
//
// Les places sont mesurées par rapport à la boîte (pas à l'écran) : faire défiler la page entre deux choix ne fausse
// pas le trajet.
type Trace = { choix: string; x: number; y: number; l: number; h: number; fond: string; quand: number };
const gardees = new Map<string, Trace>();

export function useBasculeGlissante(boite: RefObject<HTMLElement | null>, choix: string, memoire?: string) {
  const avant = useRef<Trace | null>(null);
  // À chaque affichage (pas seulement quand le choix change) : la bascule peut être dans une fenêtre fermée au premier
  // affichage, sans place à l'écran ; sa place n'est connue qu'une fois la fenêtre ouverte.
  useLayoutEffect(() => {
    const el = boite.current;
    const actif = el?.querySelector<HTMLElement>('[aria-pressed="true"], [aria-selected="true"]');
    if (!el || !actif) return;
    const base = el.getBoundingClientRect();
    const r = actif.getBoundingClientRect();
    // Bascule pas affichée (fenêtre fermée) : aucune place à l'écran, rien à retenir ni à faire glisser.
    if (r.width === 0) return;
    // Pendant un trajet, le bouton actif est rendu transparent (data-glisse) : on lève la marque le temps de relever sa
    // vraie couleur.
    const enTrajet = el.hasAttribute("data-glisse");
    if (enTrajet) el.removeAttribute("data-glisse");
    const style = getComputedStyle(actif);
    const fond = style.backgroundColor;
    if (enTrajet) el.setAttribute("data-glisse", "");
    const ici: Trace = {
      choix,
      x: r.left - base.left - el.clientLeft + el.scrollLeft,
      y: r.top - base.top - el.clientTop + el.scrollTop,
      l: r.width,
      h: r.height,
      fond,
      quand: performance.now(),
    };
    const gardee = memoire ? gardees.get(memoire) : undefined;
    const depuis = avant.current ?? (gardee && ici.quand - gardee.quand < 5000 ? gardee : null);
    avant.current = ici;
    if (memoire) gardees.set(memoire, ici);
    if (!depuis || depuis.choix === choix || typeof el.animate !== "function") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.querySelector(".bloc-bascule")?.remove();
    const bloc = document.createElement("span");
    bloc.className = "bloc-bascule";
    bloc.setAttribute("aria-hidden", "true");
    bloc.style.left = `${ici.x}px`;
    bloc.style.top = `${ici.y}px`;
    bloc.style.width = `${ici.l}px`;
    bloc.style.height = `${ici.h}px`;
    bloc.style.borderRadius = style.borderRadius;
    bloc.style.backgroundColor = ici.fond;
    el.append(bloc);
    el.setAttribute("data-glisse", "");
    const fin = () => {
      bloc.remove();
      if (!el.querySelector(".bloc-bascule")) el.removeAttribute("data-glisse");
    };
    const trajet = bloc.animate(
      [
        { transform: `translate(${depuis.x - ici.x}px, ${depuis.y - ici.y}px) scale(${depuis.l / ici.l}, ${depuis.h / ici.h})`, backgroundColor: depuis.fond },
        { transform: "none", backgroundColor: ici.fond },
      ],
      { duration: 240, easing: "cubic-bezier(0.3, 0.9, 0.3, 1)" }
    );
    // Pas d'annulation au démontage : le trajet dure un quart de seconde et se retire seul. (En développement, React
    // rejoue les effets d'un composant qui vient d'apparaître : annuler ici couperait le trajet avant qu'on le voie.)
    trajet.onfinish = fin;
    trajet.oncancel = fin;
  });
}
