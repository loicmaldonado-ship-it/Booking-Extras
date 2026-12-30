// Compteurs du trombi (30/12/2026, Loïc : « qu'il y ait le compteur : Barman (1) ; si on trie par genre, 12 femmes,
// 4 hommes ») — règles pures, sans import, pour être testées telles quelles.

// Titre d'un groupe avec son nombre de personnes : « Barman (1) », « Femme (12) ».
export function libelleGroupe(label: string, nombre: number | null | undefined): string {
  return typeof nombre === "number" && nombre > 0 ? `${label} (${nombre})` : label;
}

// Le récapitulatif des groupes, dans l'ordre du document : [{ label: "Femme", nombre: 12 }, { label: "Homme", nombre: 4 }].
// Les personnes sans groupe (aucun tri choisi) ne donnent aucune ligne : seul le total compte alors.
export function recapGroupes(items: readonly { headerLabel: string | null }[]): { label: string; nombre: number }[] {
  const groupes = new Map<string, number>();
  for (const item of items) {
    if (item.headerLabel === null) continue;
    groupes.set(item.headerLabel, (groupes.get(item.headerLabel) ?? 0) + 1);
  }
  return Array.from(groupes, ([label, nombre]) => ({ label, nombre }));
}

// « 16 personnes », « 1 personne ».
export function libelleTotal(nombre: number): string {
  return `${nombre} personne${nombre > 1 ? "s" : ""}`;
}
