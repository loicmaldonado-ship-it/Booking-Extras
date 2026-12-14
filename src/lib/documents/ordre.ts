// Ordre des trombis et fiches mensuration partagés (11/12/2026, demande de Loïc) : toujours par cachet puis par
// fonction — silhouettes et doublures d'abord, puis les figurant·es groupé·es par fonction (tous les passants, puis
// tous les clients de bar…), et par ordre alphabétique dans chaque groupe. Règles pures, sans import.

export const ORDRE_CACHETS = ["Silhouette", "Silhouette parlante", "Doublure simple", "Doublure polyvalente", "Rôle", "Figurant"];

export function rangCachet(cachet: string | null | undefined): number {
  const i = cachet ? ORDRE_CACHETS.indexOf(cachet) : -1;
  return i === -1 ? ORDRE_CACHETS.length : i;
}

export type Rangeable = { cachet: string | null; fonction: string | null; nom: string; prenom: string };

const texte = (a: string, b: string) => a.localeCompare(b, "fr", { sensitivity: "base" });

export function comparerCachetFonction(a: Rangeable, b: Rangeable): number {
  const fa = (a.fonction ?? "").trim();
  const fb = (b.fonction ?? "").trim();
  return (
    rangCachet(a.cachet) - rangCachet(b.cachet) ||
    // Sans fonction : à la fin de son cachet.
    Number(!fa) - Number(!fb) ||
    texte(fa, fb) ||
    texte(a.nom, b.nom) ||
    texte(a.prenom, b.prenom)
  );
}

export function rangerParCachetEtFonction<T>(items: T[], lire: (item: T) => Rangeable): T[] {
  return [...items].sort((a, b) => comparerCachetFonction(lire(a), lire(b)));
}

// Clé d'un groupe (un intertitre par groupe sur le trombi).
export function cleGroupe(r: Pick<Rangeable, "cachet" | "fonction">): string {
  return `${r.cachet ?? ""}·${(r.fonction ?? "").trim().toLocaleLowerCase("fr")}`;
}

// 14/12/2026, Loïc : « dans les liens partagés costumes et MES il faudra bien séparer Figurants Silhouettes doublures,
// pour la présentation et le téléchargement ». Trois catégories, toujours dans le même ordre (celui des trombis :
// silhouettes, doublures, puis figurant·es).
// 14/12/2026, Loïc : « Mets les sans cachet avec les figurants. » Un booking sans cachet est donc un·e figurant·e ;
// « autres » ne recueille plus qu'un cachet hors de ces trois catégories (un « Rôle » resté dans un booking).
export const FAMILLES = ["silhouettes", "doublures", "figurants", "autres"] as const;
export type FamilleCachet = (typeof FAMILLES)[number];

export function familleCachet(cachet: string | null | undefined): FamilleCachet {
  const c = (cachet ?? "").trim().toLocaleLowerCase("fr");
  if (c.startsWith("silhouette")) return "silhouettes";
  if (c.startsWith("doublure")) return "doublures";
  if (c === "" || c === "figurant") return "figurants";
  return "autres";
}

// Catégorie demandée dans l'adresse (?famille=…) : rien d'autre que les quatre valeurs connues.
export function parseFamille(valeur: string | string[] | null | undefined): FamilleCachet | null {
  return typeof valeur === "string" && (FAMILLES as readonly string[]).includes(valeur) ? (valeur as FamilleCachet) : null;
}

export const LIBELLE_FAMILLE: Record<FamilleCachet, { fr: string; en: string }> = {
  silhouettes: { fr: "Silhouettes", en: "Featured extras" },
  doublures: { fr: "Doublures", en: "Stand-ins and doubles" },
  figurants: { fr: "Figurant·es", en: "Extras" },
  autres: { fr: "Autres", en: "Other" },
};

// Une liste déjà rangée, coupée en catégories (les vides sont omises, l'ordre interne est gardé).
export function parFamille<T>(items: T[], cachetDe: (item: T) => string | null | undefined): { famille: FamilleCachet; membres: T[] }[] {
  return FAMILLES.map((famille) => ({ famille, membres: items.filter((i) => familleCachet(cachetDe(i)) === famille) })).filter(
    (g) => g.membres.length > 0
  );
}

// Un intertitre de catégorie n'a de sens que s'il sépare vraiment : pas quand tout le monde est « autres ».
export function familleATitrer(groupes: { famille: FamilleCachet }[]): boolean {
  return groupes.some((g) => g.famille !== "autres");
}
