import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { lireParLots } from "@/lib/supabase/par-lots";
import { aRegarder } from "./selftapes-vues-regles";

// Les selftapes que cette personne n'a pas encore ouvertes, parmi les profils affichés.
export async function selftapesARegarder(profileId: string | null, entrees: { id: string; submitted_at: string | null }[]): Promise<string[]> {
  const recues = entrees.filter((e) => e.submitted_at);
  if (!profileId || recues.length === 0) return [];
  const supabase = createAdminClient();
  type Vue = { entry_id: string; envoi_du: string };
  const [{ data: compte }, { data: vues, error }] = await Promise.all([
    supabase.from("profiles").select("created_at").eq("id", profileId).maybeSingle<{ created_at: string }>(),
    lireParLots<Vue>(recues.map((e) => e.id), (lot, from, to) =>
      supabase.from("casting_selftapes_vues").select("entry_id, envoi_du").eq("profile_id", profileId).in("entry_id", lot).order("entry_id").range(from, to).returns<Vue[]>()
    ),
  ]);
  // Lecture ratée : ne rien annoncer plutôt que de tout déclarer « à regarder ».
  if (error || !compte) return [];
  const parEntree = new Map(vues.map((v) => [v.entry_id, v.envoi_du]));
  return recues.filter((e) => aRegarder(e, parEntree, compte.created_at)).map((e) => e.id);
}

// L'accès au projet a déjà été vérifié par l'appelant.
export async function noterSelftapeVue(profileId: string, entryId: string, envoiDu: string): Promise<void> {
  const { error } = await createAdminClient()
    .from("casting_selftapes_vues")
    .upsert({ profile_id: profileId, entry_id: entryId, envoi_du: envoiDu, vu_le: new Date().toISOString() }, { onConflict: "profile_id,entry_id" });
  if (error) console.error("Selftape vue non notée :", error.message);
}
