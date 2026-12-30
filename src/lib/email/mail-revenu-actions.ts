"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";

// « C'est réglé » sur la fiche : la boîte était pleine ou l'adresse marche à nouveau. La fiche est lue avec les droits de
// la personne connectée ; une adresse corrigée, elle, retire l'alerte toute seule (déclencheur en base).
export async function marquerAdresseReglee(figurantId: string): Promise<{ error?: string }> {
  if (!(await getCurrentProfile())) return { error: "Non autorisé." };
  const { data: f } = await (await createServerSupabaseClient())
    .from("figurants")
    .select("email, agent_email")
    .eq("id", figurantId)
    .maybeSingle<{ email: string | null; agent_email: string | null }>();
  if (!f) return { error: "Profil introuvable." };
  const adresses = [f.email, f.agent_email].filter((e): e is string => !!e).map((e) => e.trim().toLowerCase());
  if (adresses.length === 0) return {};
  const { error } = await createAdminClient().from("emails_revenus").delete().in("email", adresses);
  if (error) return { error: "L'alerte n'a pas pu être retirée, réessaie." };
  revalidatePath(`/figurants/${figurantId}`);
  return {};
}
