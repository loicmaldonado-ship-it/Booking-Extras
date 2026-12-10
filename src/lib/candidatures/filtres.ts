// Choix du menu « Trier » et lecture du filtre d'âge de Candidatures (partagés entre la
// page serveur et la barre de filtres).
export const ORDRES = [
  { key: "recentes", label: "arrivée (récentes)" },
  { key: "anciennes", label: "arrivée (anciennes)" },
  { key: "nom", label: "nom" },
  { key: "age_asc", label: "plus jeunes" },
  { key: "age_desc", label: "plus âgé·es" },
  { key: "habitues", label: "habitué·es d'abord" },
] as const;
export type Ordre = (typeof ORDRES)[number]["key"];

// Âge tapé dans le filtre « de … à … ans » : un entier de 0 à 120, sinon pas de borne.
export function lireAge(valeur: string | null | undefined): number | null {
  const propre = (valeur ?? "").trim();
  if (!/^\d{1,3}$/.test(propre)) return null;
  const n = Number(propre);
  return n <= 120 ? n : null;
}
