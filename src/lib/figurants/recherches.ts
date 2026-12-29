import { createAdminClient } from "@/lib/supabase/admin";

export type RechercheEnregistree = { id: string; nom: string; requete: string };

// Les recherches gardées par ce compte, dans l'ordre où il les a créées.
export async function recherchesDe(profileId: string | null | undefined): Promise<RechercheEnregistree[]> {
  if (!profileId) return [];
  const { data } = await createAdminClient()
    .from("recherches_enregistrees")
    .select("id, nom, requete")
    .eq("profile_id", profileId)
    .order("created_at")
    .order("id")
    .returns<RechercheEnregistree[]>();
  return data ?? [];
}
