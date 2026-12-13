import "server-only";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { computeAge } from "@/lib/documents/fields";

// Une fiche de rôle sans compte (créée par une proposition d'agent, par exemple) porte le même prénom et le même nom
// qu'un profil de la base : on le signale sur la carte du Casting, sans jamais fusionner tout seul (homonymes).
export type ProfilHomonyme = { id: string; prenom: string; nom: string; age: number | null; ville: string | null };
export type Homonymes = { ficheId: string; profils: ProfilHomonyme[]; peutFusionner: boolean };

const LOT_HOMONYMES = 500;

type Ligne = { fiche_id: string; profil_id: string; prenom: string; nom: string; date_naissance: string | null; ville: string | null };

/**
 * Homonymes par entrée de casting (id d'entrée → fiche + profils). Lu avec la session de la personne connectée :
 * elle ne voit que les profils que les règles d'accès lui montrent (sans la Base Profils, pas de signalement).
 */
export async function getHomonymesEntrees(
  entrees: { id: string; figurant_id: string }[],
  peutFusionner: boolean
): Promise<Record<string, Homonymes>> {
  const ficheIds = Array.from(new Set(entrees.map((e) => e.figurant_id)));
  if (ficheIds.length === 0) return {};
  const supabase = await createServerSupabaseClient();
  const parFiche = new Map<string, ProfilHomonyme[]>();
  // Chaque appel lit la base une seule fois, quel que soit le nombre de fiches (migration 20261213000001) : des lots
  // plus gros, et lancés ensemble au lieu de l'un après l'autre.
  const lots: string[][] = [];
  for (let i = 0; i < ficheIds.length; i += LOT_HOMONYMES) lots.push(ficheIds.slice(i, i + LOT_HOMONYMES));
  const reponses = await Promise.all(lots.map((lot) => supabase.rpc("homonymes_base", { p_ids: lot })));
  for (const { data } of reponses) {
    for (const l of (data ?? []) as Ligne[]) {
      const liste = parFiche.get(l.fiche_id) ?? [];
      liste.push({ id: l.profil_id, prenom: l.prenom, nom: l.nom, age: computeAge(l.date_naissance), ville: l.ville });
      parFiche.set(l.fiche_id, liste);
    }
  }
  const resultat: Record<string, Homonymes> = {};
  for (const e of entrees) {
    const profils = parFiche.get(e.figurant_id);
    if (profils) resultat[e.id] = { ficheId: e.figurant_id, profils, peutFusionner };
  }
  return resultat;
}
