"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { checkProjetAccess, getCurrentProfile } from "@/lib/auth/session";
import { noterSelftapeVue } from "./selftapes-vues";

// Vidéo lancée depuis « ⚖️ Comparer » : la fenêtre « 🎬 Vidéos / photos », elle, le note en se chargeant.
export async function marquerSelftapeVue(entryId: string): Promise<void> {
  if (typeof entryId !== "string" || !/^[0-9a-f-]{36}$/i.test(entryId)) return;
  const profile = await getCurrentProfile();
  if (!profile) return;
  const { data: e } = await createAdminClient()
    .from("casting_entries")
    .select("projet_id, submitted_at")
    .eq("id", entryId)
    .maybeSingle<{ projet_id: string; submitted_at: string | null }>();
  if (!e?.submitted_at || (await checkProjetAccess(e.projet_id))) return;
  await noterSelftapeVue(profile.id, entryId, e.submitted_at);
}
