"use client";

import { useEffect } from "react";

// Après une navigation « douce » vers « / » avec une session d'équipe expirée, la page publique s'affiche sous
// l'ancienne barre d'équipe restée à l'écran (la barre n'est pas rechargée). Dans ce cas, on renvoie vers la
// connexion plutôt que de montrer un écran mélangé. Sans barre d'équipe (visiteur normal), ne fait rien.
export function SessionEquipeExpiree() {
  useEffect(() => {
    // Rechargement complet voulu (pas router.push) : seul un vrai chargement re-rend la barre du haut, qui sinon
    // resterait celle de l'équipe.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    if (document.querySelector("[data-barre-equipe]")) window.location.assign("/login?next=%2F");
  }, []);
  return null;
}
