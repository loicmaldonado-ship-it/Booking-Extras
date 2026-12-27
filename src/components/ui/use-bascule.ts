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
type Trace = { choix: string; rect: DOMRect; fond: string; quand: number };
const gardees = new Map<string, Trace>();

export function useBasculeGlissante(boite: RefObject<HTMLElement | null>, choix: string, memoire?: string) {
  const avant = useRef<Trace | null>(null);
  useLayoutEffect(() => {
    const el = boite.current;
    const actif = el?.querySelector<HTMLElement>('[aria-pressed="true"], [aria-selected="true"]');
    if (!el || !actif) {
      avant.current = null;
      return;
    }
    const style = getComputedStyle(actif);
    const ici = { choix, rect: actif.getBoundingClientRect(), fond: style.backgroundColor, quand: performance.now() };
    const gardee = memoire ? gardees.get(memoire) : undefined;
    const depuis = avant.current ?? (gardee && ici.quand - gardee.quand < 5000 ? gardee : null);
    avant.current = ici;
    if (memoire) gardees.set(memoire, ici);
    if (!depuis || depuis.choix === choix || typeof el.animate !== "function") return;
    // Bascule pas affichée (fenêtre fermée) : aucune place à l'écran, rien à faire glisser.
    if (ici.rect.width === 0 || depuis.rect.width === 0) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const base = el.getBoundingClientRect();
    const bloc = document.createElement("span");
    bloc.className = "bloc-bascule";
    bloc.setAttribute("aria-hidden", "true");
    bloc.style.left = `${ici.rect.left - base.left - el.clientLeft + el.scrollLeft}px`;
    bloc.style.top = `${ici.rect.top - base.top - el.clientTop + el.scrollTop}px`;
    bloc.style.width = `${ici.rect.width}px`;
    bloc.style.height = `${ici.rect.height}px`;
    bloc.style.borderRadius = style.borderRadius;
    bloc.style.backgroundColor = ici.fond;
    el.append(bloc);
    el.setAttribute("data-glisse", "");
    const fin = () => {
      bloc.remove();
      el.removeAttribute("data-glisse");
    };
    const trajet = bloc.animate(
      [
        {
          transform: `translate(${depuis.rect.left - ici.rect.left}px, ${depuis.rect.top - ici.rect.top}px) scale(${depuis.rect.width / ici.rect.width}, ${depuis.rect.height / ici.rect.height})`,
          backgroundColor: depuis.fond,
        },
        { transform: "none", backgroundColor: ici.fond },
      ],
      { duration: 240, easing: "cubic-bezier(0.3, 0.9, 0.3, 1)" }
    );
    // Pas d'annulation au démontage : le trajet dure un quart de seconde et se retire seul. (En développement, React
    // rejoue les effets d'un composant qui vient d'apparaître : annuler ici couperait le trajet avant qu'on le voie.)
    trajet.onfinish = fin;
    trajet.oncancel = fin;
  }, [boite, choix, memoire]);
}
