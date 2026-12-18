// Aperçu avant envoi : les variables du message ({lieu}, {cachet}…) qui resteraient vides pour certaines personnes.
// Le message partirait avec un blanc à cet endroit ; on le dit avant l'envoi. Fichier sans dépendance (tests).

export type VariableVide = { variable: string; nb: number };

export function variablesVides(texte: string, jetonsParPersonne: Record<string, string | undefined>[]): VariableVide[] {
  const utilisees = [...new Set([...texte.matchAll(/\{([a-z_]+)\}/g)].map((m) => m[1]))];
  return utilisees
    .map((variable) => ({
      variable,
      // Seulement les variables connues : un mot entre accolades qui n'en est pas une n'est pas signalé.
      nb: jetonsParPersonne.filter((j) => variable in j && !(j[variable] ?? "").trim()).length,
    }))
    .filter((v) => v.nb > 0);
}
