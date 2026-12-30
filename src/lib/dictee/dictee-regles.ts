// Notes dictées (30/12/2026, Loïc : « Notes dictées — tu peux les lancer ») : règles pures, sans navigateur.

// Ajoute une phrase dictée à ce qui est déjà écrit dans le champ : une espace entre les deux, une majuscule en début de
// note ou après un point, et rien du tout si la dictée est vide.
export function ajouterDictee(actuel: string, dicte: string): string {
  const phrase = dicte.trim().replace(/\s+/g, " ");
  if (!phrase) return actuel;
  const base = actuel.replace(/[ \t]+$/, "");
  const debutDePhrase = base === "" || /[.!?…\n]$/.test(base);
  const texte = debutDePhrase ? phrase.charAt(0).toLocaleUpperCase("fr") + phrase.slice(1) : phrase;
  if (base === "") return texte;
  return base + (base.endsWith("\n") ? "" : " ") + texte;
}

// Ce que le navigateur répond quand la dictée échoue, dit en clair. « aborted » = on a arrêté nous-mêmes : pas un échec.
export function messageErreurDictee(code: string): string | null {
  switch (code) {
    case "aborted":
      return null;
    case "not-allowed":
    case "service-not-allowed":
      return "Micro refusé : autorise le micro pour ce site dans ton navigateur.";
    case "audio-capture":
      return "Aucun micro trouvé sur cet appareil.";
    case "no-speech":
      return "Je n'ai rien entendu. Réessaie en parlant près du micro.";
    case "network":
      return "La dictée a besoin d'internet (ou n'est pas disponible dans ce navigateur).";
    default:
      return "La dictée n'a pas marché. Réessaie.";
  }
}
