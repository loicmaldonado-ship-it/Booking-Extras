// Range des éléments (annonces…) par projet : projets dans l'ordre alphabétique, « Sans projet » à la fin ; l'ordre
// d'origine est gardé à l'intérieur de chaque projet.
export type GroupeProjet<T> = { projetId: string | null; nom: string; elements: T[] };

export function grouperParProjet<T>(elements: T[], projet: (e: T) => { id: string | null; nom: string | null }): GroupeProjet<T>[] {
  const groupes = new Map<string, GroupeProjet<T>>();
  for (const e of elements) {
    const { id, nom } = projet(e);
    const cle = id ?? "";
    const g = groupes.get(cle) ?? { projetId: id, nom: nom?.trim() || "Sans projet", elements: [] };
    g.elements.push(e);
    groupes.set(cle, g);
  }
  return [...groupes.values()].sort((a, b) => {
    if (!a.projetId !== !b.projetId) return a.projetId ? -1 : 1;
    return a.nom.localeCompare(b.nom, "fr", { sensitivity: "base" });
  });
}
