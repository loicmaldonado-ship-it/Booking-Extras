// Recherche dans la vue globale du Casting (16/12/2026) : nom de profil ou nom de rôle, sans accents ni majuscules.

export function normaliser(t: string): string {
  return t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

// Chaque mot tapé doit se retrouver dans le texte (« camille vit » trouve « Camille VITESSE012 »).
export function correspond(texte: string, recherche: string): boolean {
  const q = normaliser(recherche);
  if (!q) return true;
  const t = normaliser(texte);
  return q.split(" ").every((mot) => t.includes(mot));
}
