// Règle du site pour les personnes : affichage « Prénom NOM » (ex. Loïc
// MALDONADO) et rangement par ordre alphabétique du nom, puis du prénom.

type Personne = { prenom?: string | null; nom?: string | null } | null | undefined;

// « jean-michel » / « JEAN-MICHEL » → « Jean-Michel ».
export function formatPrenom(prenom: string | null | undefined): string {
  return (prenom ?? "")
    .trim()
    .toLocaleLowerCase("fr-FR")
    .replace(/(^|[\s\-'’])(\p{L})/gu, (_, sep: string, lettre: string) => sep + lettre.toLocaleUpperCase("fr-FR"));
}

export function formatNom(nom: string | null | undefined): string {
  return (nom ?? "").trim().toLocaleUpperCase("fr-FR");
}

export function nomComplet(p: Personne): string {
  if (!p) return "";
  return [formatPrenom(p.prenom), formatNom(p.nom)].filter(Boolean).join(" ");
}

// Prénom saisi deux fois (14/12/2026, Loïc : « beaucoup de gens mettent deux fois leur prénom ») : le champ Nom
// contient « Affoue Kouassi » au lieu de « Kouassi », et la carte affiche « Affoue AFFOUE KOUASSI ». Renvoie le nom
// de famille sans le prénom quand le nom commence (ou finit) par le prénom, mot pour mot, sans tenir compte des
// majuscules ni des accents ; sinon null. « Paul / Paulin » ou un nom égal au prénom ne sont pas touchés : on ne
// propose une correction que lorsqu'il reste quelque chose.
export function nomSansPrenom(prenom: string | null | undefined, nom: string | null | undefined): string | null {
  const mots = (texte: string | null | undefined) => (texte ?? "").trim().split(/\s+/).filter(Boolean);
  const cle = (mot: string) => mot.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr-FR");
  const p = mots(prenom);
  const n = mots(nom);
  if (p.length === 0 || n.length <= p.length) return null;
  const pareil = (debut: number) => p.every((mot, i) => cle(mot) === cle(n[debut + i]));
  if (pareil(0)) return n.slice(p.length).join(" ");
  if (pareil(n.length - p.length)) return n.slice(0, n.length - p.length).join(" ");
  return null;
}

const collator = new Intl.Collator("fr", { sensitivity: "base", numeric: true });

// Ordre alphabétique : nom, puis prénom (accents et majuscules ignorés).
export function comparerNoms(a: Personne, b: Personne): number {
  return collator.compare(a?.nom ?? "", b?.nom ?? "") || collator.compare(a?.prenom ?? "", b?.prenom ?? "");
}

// Trie une liste selon la personne de chaque élément (copie, stable).
export function trierParNom<T>(liste: readonly T[], personne: (item: T) => Personne): T[] {
  return [...liste].sort((a, b) => comparerNoms(personne(a), personne(b)));
}
