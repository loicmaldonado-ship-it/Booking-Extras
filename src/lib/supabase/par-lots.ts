import { fetchAll } from "./fetch-all";

// Une liste passée à .in() voyage dans l'adresse de la requête : au-delà d'environ 200 identifiants, le serveur la
// refuse (« URI too long ») et l'appelant reçoit data = null — la page s'affiche alors sans photos, sans messages,
// sans raccords, sans aucune erreur visible. Constaté le 05/12/2026 sur une journée de 300 bookings.
//
// lireParLots découpe la liste en lots de 150 (lus en même temps) et lit chaque lot jusqu'au bout (au-delà du plafond
// de 1000 lignes, voir fetch-all). La requête doit avoir un ordre stable (clé unique en dernier). L'ordre global n'est
// pas garanti d'un lot à l'autre : si l'appelant en a besoin, il retrie.
export const LOT_IDS = 150;

type Erreur = { message: string } | null;

export function enLots<I>(ids: I[], taille = LOT_IDS): I[][] {
  const uniques = Array.from(new Set(ids));
  const lots: I[][] = [];
  for (let i = 0; i < uniques.length; i += taille) lots.push(uniques.slice(i, i + taille));
  return lots;
}

export async function lireParLots<T, I = string>(
  ids: I[],
  requete: (lot: I[], from: number, to: number) => PromiseLike<{ data: T[] | null; error: Erreur }>,
  taille = LOT_IDS
): Promise<{ data: T[]; error: Erreur }> {
  const reponses = await Promise.all(enLots(ids, taille).map((lot) => fetchAll<T>((from, to) => requete(lot, from, to))));
  const data: T[] = [];
  let error: Erreur = null;
  for (const r of reponses) {
    data.push(...r.data);
    error ??= r.error;
  }
  return { data, error };
}

// Écritures (update / delete) sur une longue liste : lot après lot, arrêt à la première erreur.
export async function ecrireParLots<I = string>(
  ids: I[],
  requete: (lot: I[]) => PromiseLike<{ error: Erreur }>,
  taille = LOT_IDS
): Promise<{ error: Erreur }> {
  for (const lot of enLots(ids, taille)) {
    const { error } = await requete(lot);
    if (error) return { error };
  }
  return { error: null };
}
