import type { CategorieCachet } from "@/lib/casting/types";

// Lien réal « tout le casting » : une partie à la fois (rôles, silhouettes, doublures), comme sur la page Casting.
// Une partie n'apparaît que lorsqu'au moins un de ses rôles est visible sur le lien (Loïc, 22/12/2026).
export const PARTIES_LIEN: CategorieCachet[] = ["role", "silhouette", "doublure"];

export function partiesVisibles(rolesVisibles: { categorie_cachet: CategorieCachet }[]): CategorieCachet[] {
  return PARTIES_LIEN.filter((p) => rolesVisibles.some((r) => r.categorie_cachet === p));
}

// Partie demandée dans l'adresse (?partie=) si elle est visible, sinon la première visible ; null sans aucune.
export function partieAffichee(demande: string | undefined, visibles: CategorieCachet[]): CategorieCachet | null {
  const p = visibles.find((v) => v === demande);
  return p ?? visibles[0] ?? null;
}
