// Réponses toutes prêtes de la bulle (31/12/2026). Vouvoiement : elles partent aux profils.
export const PHRASES_DEPART = [
  "Bien noté, merci !",
  "Merci pour votre réponse. Vous recevrez votre heure de convocation la veille.",
  "C'est noté, merci de nous avoir prévenus. À une prochaine fois !",
  "Pouvez-vous nous confirmer votre présence en répondant à ce message ?",
];
export const PHRASES_MAX = 12;
export const PHRASE_LONGUEUR_MAX = 600;

// Ce qu'on garde : sans les champs vidés ni les doublons, dans l'ordre écrit.
export function phrasesPropres(phrases: unknown): string[] {
  if (!Array.isArray(phrases)) return [];
  const propres = phrases.filter((p): p is string => typeof p === "string").map((p) => p.trim().slice(0, PHRASE_LONGUEUR_MAX)).filter(Boolean);
  return [...new Set(propres)].slice(0, PHRASES_MAX);
}

// Un clic écrit la phrase dans la réponse, à la suite de ce qui y est déjà. Rien ne part.
export function ajouterPhrase(texte: string, phrase: string): string {
  const debut = texte.trimEnd();
  return debut ? `${debut}\n${phrase}` : phrase;
}
