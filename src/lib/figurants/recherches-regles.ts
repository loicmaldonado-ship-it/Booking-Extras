// Recherches enregistrées de la Base Profils (29/12/2026) : règles pures, sans import, pour être testées telles quelles.

export const RECHERCHES_MAX = 30;
export const NOM_RECHERCHE_MAX = 60;

// Ce qui ne fait pas partie d'une recherche : la vue, la page, les marqueurs de passage.
const HORS_RECHERCHE = new Set(["vue", "page", "liste", "cree"]);
// Présents dans l'adresse sans être un critère à eux seuls.
// « dans_liste » : une liste ouverte seule n'est pas une recherche à garder ; avec des critères, elle est gardée avec eux.
const PAS_UN_CRITERE = new Set(["profil", "lancee", "dans_liste"]);

// Les critères d'une adresse, prêts à être gardés : clés simples, valeurs courtes, sans la vue ni la page.
// null = rien à garder (aucun critère, ou adresse trop longue).
export function requeteAGarder(adresse: string): string | null {
  const entree = new URLSearchParams(adresse.replace(/^[^?]*\?/, ""));
  const sortie = new URLSearchParams();
  let criteres = 0;
  for (const [cle, valeur] of entree) {
    if (HORS_RECHERCHE.has(cle) || !/^[a-z0-9_]{1,40}$/.test(cle)) continue;
    const texte = valeur.trim();
    if (!texte || texte.length > 200) continue;
    sortie.set(cle, texte);
    if (!PAS_UN_CRITERE.has(cle)) criteres += 1;
  }
  const requete = sortie.toString();
  if (criteres === 0 || requete.length > 1500) return null;
  return requete;
}

// Deux adresses disent la même recherche si elles portent les mêmes critères, quel que soit leur ordre.
export function memeRecherche(a: string, b: string): boolean {
  const cle = (r: string) => {
    const propre = requeteAGarder(r);
    return propre === null ? null : Array.from(new URLSearchParams(propre)).sort(([x], [y]) => x.localeCompare(y)).join("&");
  };
  const ca = cle(a);
  return ca !== null && ca === cle(b);
}

export function nomRecherche(nom: string): string {
  return nom.replace(/\s+/g, " ").trim().slice(0, NOM_RECHERCHE_MAX);
}
