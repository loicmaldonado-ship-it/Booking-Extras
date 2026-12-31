// « 👀 Pas encore regardée » (31/12/2026) : une selftape reçue que la personne connectée n'a pas encore ouverte.
// `vues` : par profil du rôle, la date d'envoi de la selftape déjà ouverte. Une nouvelle version (envoi plus récent)
// redevient à regarder. `compteDu` : création du compte ; ce qui est arrivé avant ne lui est pas réclamé.
export function aRegarder(entree: { id: string; submitted_at: string | null }, vues: Map<string, string>, compteDu: string): boolean {
  if (!entree.submitted_at) return false;
  const envoi = Date.parse(entree.submitted_at);
  if (envoi < Date.parse(compteDu)) return false;
  const vue = vues.get(entree.id);
  return !vue || Date.parse(vue) < envoi;
}

export function phraseARegarder(n: number): string | null {
  return n > 0 ? `${n} selftape${n > 1 ? "s" : ""} à regarder` : null;
}
