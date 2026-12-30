"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { champManquant, montrerManque, noterCarteOuverte, retrouverCarte } from "@/components/ui/aides-regard-dom";

// Aides pour l'œil (30/12/2026, choisies par Loïc) : montées une fois pour tout le site, chacune ne joue qu'une fois et
// rien ne clignote. Elles ne changent jamais ce que fait un bouton.
export function AidesRegard() {
  const chemin = usePathname();
  const precedent = useRef(chemin);

  // « Le bon bouton s'allume » : un bouton plein éteint qui devient utilisable parce qu'on vient de remplir ou de cocher
  // quelque chose. Pas quand il se rallume tout seul après un enregistrement.
  useEffect(() => {
    let geste: { quand: number; ou: EventTarget | null } = { quand: 0, ou: null };
    const noter = (e: Event) => {
      geste = { quand: performance.now(), ou: e.target };
    };
    const guetteur = new MutationObserver((changements) => {
      for (const c of changements) {
        const bouton = c.target;
        if (!(bouton instanceof HTMLButtonElement) || bouton.disabled || c.oldValue === null) continue;
        if (!bouton.matches('.btn-plein, [class~="bg-coral"]')) continue;
        if (performance.now() - geste.quand > 600 || (geste.ou instanceof Node && bouton.contains(geste.ou))) continue;
        bouton.classList.add("bouton-allume");
        bouton.addEventListener("animationend", () => bouton.classList.remove("bouton-allume"), { once: true });
      }
    });
    guetteur.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["disabled"], attributeOldValue: true });
    for (const nom of ["input", "change", "click"]) document.addEventListener(nom, noter, true);
    return () => {
      guetteur.disconnect();
      for (const nom of ["input", "change", "click"]) document.removeEventListener(nom, noter, true);
    };
  }, []);

  // « Il manque ça » : clic sur un bouton encore éteint, ou formulaire envoyé avec un champ obligatoire vide.
  useEffect(() => {
    const surClic = (e: PointerEvent) => {
      if (e.button !== 0 || !(e.target instanceof Element)) return;
      const champ = champManquant(e.target, e.clientX, e.clientY);
      if (champ) montrerManque(champ);
    };
    let dejaMontre = 0;
    const surInvalide = (e: Event) => {
      // Un formulaire signale tous ses champs d'un coup : on montre le premier.
      if (performance.now() - dejaMontre < 300 || !(e.target instanceof HTMLElement)) return;
      dejaMontre = performance.now();
      montrerManque(e.target, false);
    };
    document.addEventListener("pointerup", surClic);
    document.addEventListener("invalid", surInvalide, true);
    return () => {
      document.removeEventListener("pointerup", surClic);
      document.removeEventListener("invalid", surInvalide, true);
    };
  }, []);

  // « Tu étais là » : la carte ouverte est retenue au clic, et encadrée un instant au retour sur la page.
  useEffect(() => {
    document.addEventListener("click", noterCarteOuverte, true);
    return () => document.removeEventListener("click", noterCarteOuverte, true);
  }, []);
  useEffect(() => {
    if (precedent.current === chemin) return;
    precedent.current = chemin;
    return retrouverCarte(chemin);
  }, [chemin]);

  return null;
}
