"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { voitProfilsSensibles } from "@/lib/figurants/sensibles";

// Réserver (ou rendre) le contact d'un profil : réservé aux comptes désignés, revérifié par la base
// (reserver_contact_profil, migration 20261210000007).
export async function reserverContactProfil(figurantId: string, oui: boolean): Promise<{ error?: string }> {
  if (!figurantId) return { error: "Profil introuvable." };
  if (!(await voitProfilsSensibles())) return { error: "Ce réglage est réservé à la direction de casting." };
  const supabase = await createServerSupabaseClient();
  // La fiche doit être visible de la personne connectée (mêmes règles que la Base Profils).
  const { data: fiche } = await supabase.from("figurants").select("id").eq("id", figurantId).maybeSingle();
  if (!fiche) return { error: "Profil introuvable." };
  const { error } = await supabase.rpc("reserver_contact_profil", { p_figurant: figurantId, p_oui: oui });
  if (error) {
    if (error.hint === "a_un_compte") return { error: "Ce profil a un compte sur le site : son contact ne peut pas être réservé." };
    if (error.code === "23505") return { error: "Impossible de rendre le contact : un autre profil porte déjà cet email." };
    return { error: "Rien n'a été changé : " + error.message };
  }
  revalidatePath(`/figurants/${figurantId}`);
  revalidatePath("/figurants");
  return {};
}
