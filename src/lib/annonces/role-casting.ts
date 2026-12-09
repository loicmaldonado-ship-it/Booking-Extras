"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkProjetAccess } from "@/lib/auth/session";

// Lie (ou délie) un rôle de casting du même projet à l'annonce.
export async function lierRoleCasting(annonceId: string, roleId: string | null): Promise<{ error?: string }> {
  const supabase = createAdminClient();
  const { data: annonce } = await supabase.from("annonces").select("projet_id").eq("id", annonceId).maybeSingle();
  if (!annonce) return { error: "Annonce introuvable." };
  const accessError = await checkProjetAccess(annonce.projet_id);
  if (accessError) return { error: accessError };
  if (roleId) {
    const { data: role } = await supabase.from("casting_roles").select("projet_id").eq("id", roleId).maybeSingle();
    if (!role || role.projet_id !== annonce.projet_id) return { error: "Ce rôle n'est pas dans le projet de l'annonce." };
  }
  const { error } = await supabase.from("annonces").update({ casting_role_id: roleId }).eq("id", annonceId);
  if (error) return { error: "Le rôle n'a pas pu être lié." };
  revalidatePath(`/annonces/${annonceId}`);
  revalidatePath("/candidatures");
  return {};
}
