import type { createAdminClient } from "@/lib/supabase/admin";

// Disponibilités d'une annonce, une entrée par candidat·e : positions (à partir de 1) de ses jours disponibles dans
// dateIds. Un seul appel à la fonction SQL dispos_annonce (migration 20261209000002) qui renvoie tout d'un bloc ; avant,
// dispos_par_candidature était lue par paquets de 1000 lignes et recalculait toute l'annonce à chaque paquet (3 appels
// de 224 ms pour la plus grosse annonce, en deux vagues successives).
export type DisposCandidature = { candidature_id: string; positions: number[] };

// Bloc renvoyé par la base : { "<candidature_id>": "1,2,5", ... }.
export function lireBlocDispos(bloc: unknown): DisposCandidature[] {
  if (!bloc || typeof bloc !== "object" || Array.isArray(bloc)) return [];
  const lignes: DisposCandidature[] = [];
  for (const [candidatureId, valeur] of Object.entries(bloc as Record<string, unknown>)) {
    if (typeof valeur !== "string") continue;
    const positions = valeur
      .split(",")
      .map((p) => Number(p))
      .filter((p) => Number.isInteger(p) && p > 0);
    lignes.push({ candidature_id: candidatureId, positions });
  }
  return lignes;
}

export async function lireDisposAnnonce(
  supabase: ReturnType<typeof createAdminClient>,
  annonceId: string,
  dateIds: string[]
): Promise<{ data: DisposCandidature[]; error: { message: string } | null }> {
  if (dateIds.length === 0) return { data: [], error: null };
  const { data, error } = await supabase.rpc("dispos_annonce", { p_annonce_id: annonceId, p_dates: dateIds });
  if (error) return { data: [], error };
  return { data: lireBlocDispos(data), error: null };
}
