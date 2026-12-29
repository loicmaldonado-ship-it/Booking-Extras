// Listes de profils (29/12/2026) : règles pures, sans import, pour être testées telles quelles.

export const LISTES_MAX = 50;
export const NOM_LISTE_MAX = 60;
// Profils ajoutés ou retirés en une fois (une page de la Base Profils, largement).
export const AJOUT_MAX = 500;

export type ListeProfils = { id: string; nom: string; nombre: number };

export function nomListe(nom: string): string {
  return nom.replace(/\s+/g, " ").trim().slice(0, NOM_LISTE_MAX);
}

// Même nom, majuscules et accents mis à part : « habitués » = « Habitues ».
export function memeNomListe(a: string, b: string): boolean {
  const cle = (t: string) => nomListe(t).normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr-FR");
  return cle(a) === cle(b);
}

// Rangée par nom, comme toutes les listes du site.
export function rangerListes<T extends { nom: string }>(listes: T[]): T[] {
  const collator = new Intl.Collator("fr", { sensitivity: "base", numeric: true });
  return [...listes].sort((a, b) => collator.compare(a.nom, b.nom));
}
