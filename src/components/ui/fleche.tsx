import type { ReactNode } from "react";

// « La flèche qui avance » (30/12/2026) : dans un bouton ou un lien qui mène ailleurs (« Voir tout → », « ← Retour »,
// « Ouvrir ↗ »), la flèche glisse un peu quand on le vise (globals.css, .fleche). Seulement quand le contenu n'est que
// du texte ; le tout reste d'un seul tenant pour ne pas ajouter d'espace dans les boutons.
const AU_BOUT = /^([\s\S]*?)(→|↗)\s*$/;
const AU_DEBUT = /^\s*(←)([\s\S]*)$/;

export function avecFleche(children: ReactNode): ReactNode {
  const morceaux = Array.isArray(children) ? children : [children];
  if (morceaux.length === 0 || !morceaux.every((m) => typeof m === "string" || typeof m === "number")) return children;
  const texte = morceaux.join("");
  const bout = AU_BOUT.exec(texte);
  if (bout) {
    return (
      <span>
        {bout[1]}
        <span className={bout[2] === "↗" ? "fleche fleche-dehors" : "fleche"}>{bout[2]}</span>
      </span>
    );
  }
  const debut = AU_DEBUT.exec(texte);
  if (debut) {
    return (
      <span>
        <span className="fleche fleche-retour">{debut[1]}</span>
        {debut[2]}
      </span>
    );
  }
  return children;
}
