// Panneau de recherche de la Base Profils : construction de l'adresse et compte des critères. Sans import, pour être
// testé tel quel.

// Critères rangés dans « Plus de critères », en plus des mensurations et des tailles de vêtements.
export const CLES_PLUS_FIXES = ["code_postal"];

// Ce qui n'est pas un critère de recherche (type de profil, vue, page, marqueurs).
const HORS_CRITERES = new Set(["profil", "vue", "page", "lancee", "liste"]);

// Adresse de la recherche : seulement les critères remplis, le type de profil et la vue gardés, retour en page 1.
// `lancee=1` : une recherche lancée sur un type de profil compte comme un critère (comptes sans accès complet).
export function adresseRecherche(
  valeurs: Record<string, string | undefined>,
  fixes: { profil?: string | null; vue?: string | null }
): string {
  const sp = new URLSearchParams();
  for (const [cle, valeur] of Object.entries(valeurs)) {
    if (HORS_CRITERES.has(cle)) continue;
    const texte = (valeur ?? "").trim();
    if (texte) sp.set(cle, texte);
  }
  if (fixes.profil) sp.set("profil", fixes.profil);
  sp.set("lancee", "1");
  if (fixes.vue) sp.set("vue", fixes.vue);
  return `/figurants?${sp.toString()}`;
}

// Nombre de critères en cours parmi `cles` ; une plage « de … à … » compte pour un seul critère.
export function compterCriteres(valeurs: Record<string, string | undefined>, cles: string[]): number {
  const vus = new Set<string>();
  for (const cle of cles) {
    if (HORS_CRITERES.has(cle)) continue;
    if (!(valeurs[cle] ?? "").trim()) continue;
    vus.add(cle.replace(/_(min|max)$/, ""));
  }
  return vus.size;
}
