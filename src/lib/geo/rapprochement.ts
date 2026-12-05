import { distanceKm, type Point } from "./distance";

// Rapprochements proposés pour le covoiturage : qui habite assez près de qui pour partager une voiture.

export type PersonneCovoit = {
  id: string;
  point: Point | null;
  role: string | null;
  // Conducteur·rice (id de la personne) pour un·e passager·ère.
  conducteurId: string | null;
  // Places de la voiture pour un·e conducteur·rice (null = non précisé : pas de limite).
  places: number | null;
  // A une voiture (info de la fiche) : sert à désigner qui conduit dans un nouveau groupe.
  aVoiture: boolean;
};

export type Suggestion =
  // Des personnes sans covoiturage proches d'un·e conducteur·rice : les mettre dans sa voiture.
  | { type: "voiture"; conducteurId: string; passagers: { id: string; km: number }[] }
  // Des personnes sans covoiturage proches les unes des autres, sans conducteur·rice près d'elles : former une voiture.
  // `conducteurId` = qui conduirait (a une voiture), null si personne n'en a : à choisir.
  | { type: "groupe"; ids: string[]; conducteurId: string | null; kmMax: number };

// Taille maximale d'un groupe proposé (conducteur·rice compris·e) : une voiture.
export const PLACES_VOITURE = 5;

export function suggererRapprochements(personnes: PersonneCovoit[], rayonKm: number): Suggestion[] {
  const conducteurs = personnes.filter((p) => p.role === "conducteur" && p.point);
  const libres = new Map<string, number>(
    conducteurs.map((c) => {
      const deja = personnes.filter((p) => p.conducteurId === c.id).length;
      return [c.id, c.places == null ? Number.POSITIVE_INFINITY : Math.max(0, c.places - deja)];
    })
  );
  const sansRole = personnes.filter((p) => !p.role && p.point);

  // 1. Chacun·e vers le·la conducteur·rice le·la plus proche qui a encore de la place, les plus proches d'abord.
  const paires: { id: string; conducteurId: string; km: number }[] = [];
  for (const p of sansRole) {
    for (const c of conducteurs) {
      const km = distanceKm(p.point as Point, c.point as Point);
      if (km <= rayonKm) paires.push({ id: p.id, conducteurId: c.id, km });
    }
  }
  paires.sort((a, b) => a.km - b.km);
  const placees = new Set<string>();
  const parConducteur = new Map<string, { id: string; km: number }[]>();
  for (const pr of paires) {
    if (placees.has(pr.id) || (libres.get(pr.conducteurId) ?? 0) <= 0) continue;
    placees.add(pr.id);
    libres.set(pr.conducteurId, (libres.get(pr.conducteurId) ?? 0) - 1);
    const liste = parConducteur.get(pr.conducteurId) ?? [];
    liste.push({ id: pr.id, km: pr.km });
    parConducteur.set(pr.conducteurId, liste);
  }
  const suggestions: Suggestion[] = Array.from(parConducteur.entries()).map(([conducteurId, passagers]) => ({
    type: "voiture" as const,
    conducteurId,
    passagers,
  }));

  // 2. Les autres sans covoiturage : groupes de voisin·es, en partant de la personne qui a le plus de voisin·es.
  const restants = sansRole.filter((p) => !placees.has(p.id));
  const voisins = (p: PersonneCovoit, parmi: PersonneCovoit[]) =>
    parmi
      .filter((q) => q.id !== p.id)
      .map((q) => ({ q, km: distanceKm(p.point as Point, q.point as Point) }))
      .filter((v) => v.km <= rayonKm)
      .sort((a, b) => a.km - b.km);
  let pool = [...restants];
  while (pool.length >= 2) {
    const graine = [...pool].sort((a, b) => voisins(b, pool).length - voisins(a, pool).length)[0];
    const proches = voisins(graine, pool).slice(0, PLACES_VOITURE - 1);
    if (proches.length === 0) break;
    const membres = [graine, ...proches.map((v) => v.q)];
    let kmMax = 0;
    for (const a of membres) for (const b of membres) kmMax = Math.max(kmMax, distanceKm(a.point as Point, b.point as Point));
    const conducteur = membres.find((m) => m.aVoiture) ?? null;
    suggestions.push({ type: "groupe", ids: membres.map((m) => m.id), conducteurId: conducteur?.id ?? null, kmMax });
    const pris = new Set(membres.map((m) => m.id));
    pool = pool.filter((p) => !pris.has(p.id));
  }
  return suggestions;
}
