"use client";

import NextLink, { useLinkStatus } from "next/link";
import { useState, type ComponentProps } from "react";
import { createPortal } from "react-dom";
import { avecFleche } from "@/components/ui/fleche";

// Lien du site (vitesse, 12/12/2026) — c'est lui qu'on importe partout à la place du lien de Next
// (tests/vitesse-appels-groupes.test.mjs le vérifie). Deux différences, mesurées :
//
// 1. Rien n'est demandé au serveur tant que le lien n'est pas visé (pointeur dessus, doigt, clavier). Le lien de Next
//    demande un aperçu de sa page dès qu'il apparaît à l'écran : une vingtaine de demandes à chaque ouverture de page,
//    pour des liens que personne n'allait suivre, en concurrence avec la page elle-même.
// 2. Dès le clic, un trait de chargement passe en haut de l'écran, jusqu'à l'arrivée de la page. Il remplace l'écran
//    d'attente gris (l'ancien src/app/loading.tsx) : une fois affiché, celui-ci restait au moins 300 ms à l'écran
//    (règle de React), même quand la page était prête avant — 180 ms de serveur devenaient 380 ms d'attente.
//
// Un `prefetch` donné explicitement (true ou false) garde la main.
export default function Lien({ prefetch, onMouseEnter, onTouchStart, onFocus, children, ...props }: ComponentProps<typeof NextLink>) {
  const [vise, setVise] = useState(false);
  return (
    <NextLink
      {...props}
      prefetch={prefetch ?? (vise ? null : false)}
      onMouseEnter={(e) => {
        setVise(true);
        onMouseEnter?.(e);
      }}
      onTouchStart={(e) => {
        setVise(true);
        onTouchStart?.(e);
      }}
      onFocus={(e) => {
        setVise(true);
        onFocus?.(e);
      }}
    >
      {avecFleche(children)}
      <TemoinLien />
    </NextLink>
  );
}

// Dans le lien, sans rien y afficher : fait passer le trait de chargement tant que sa page n'est pas arrivée.
function TemoinLien() {
  const { pending } = useLinkStatus();
  return pending ? <TraitChargement /> : null;
}

// Trait fin en haut de l'écran pendant un changement de page — aussi utilisé pour les changements lancés autrement que
// par un lien (lanceur de sections). Annoncé aux lecteurs d'écran ; il n'apparaît qu'après un court instant (voir
// globals.css), pour ne pas clignoter quand la page arrive tout de suite. Rendu seulement après un clic : jamais sur
// le serveur.
export function TraitChargement() {
  return createPortal(
    <div className="trait-chargement" role="progressbar" aria-label="Chargement de la page" aria-busy="true">
      <span />
    </div>,
    document.body
  );
}
