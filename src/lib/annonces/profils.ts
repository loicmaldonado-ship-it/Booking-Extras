"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkAnnonceAccess } from "./access";
import { PROFIL_NOM_MAX } from "./profils-types";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function addAnnonceProfil(annonceId: string, _prevState: unknown, formData: FormData) {
  if (!UUID_RE.test(annonceId)) return { error: "Annonce introuvable." };
  const accessError = await checkAnnonceAccess(annonceId);
  if (accessError) return { error: accessError };
  const nom = String(formData.get("nom") ?? "").replace(/\s+/g, " ").trim();
  const aDeux = formData.get("a_deux") === "on";
  if (!nom) return { error: "Nom du profil requis." };
  if (nom.length > PROFIL_NOM_MAX) return { error: `Nom trop long (${PROFIL_NOM_MAX} caractères maximum).` };

  const supabase = createAdminClient();
  const { count } = await supabase.from("annonce_profils").select("id", { count: "exact", head: true }).eq("annonce_id", annonceId);
  if ((count ?? 0) >= 12) return { error: "12 profils maximum par annonce." };
  const { error } = await supabase.from("annonce_profils").insert({ annonce_id: annonceId, nom, a_deux: aDeux, ordre: count ?? 0 });
  if (error) return { error: error.code === "23505" ? "Ce profil existe déjà dans l'annonce." : "Ajout impossible. Réessaie." };
  revalidatePath(`/annonces/${annonceId}`);
  revalidatePath("/candidatures");
  return { success: true as const };
}

// Supprimer un profil le retire aussi des candidatures (elles restent dans l'annonce).
export async function removeAnnonceProfil(id: string, annonceId: string): Promise<{ error?: string }> {
  if (!UUID_RE.test(id) || !UUID_RE.test(annonceId)) return { error: "Profil introuvable." };
  const accessError = await checkAnnonceAccess(annonceId);
  if (accessError) return { error: accessError };
  const { error } = await createAdminClient().from("annonce_profils").delete().eq("id", id).eq("annonce_id", annonceId);
  if (error) return { error: "Suppression impossible." };
  revalidatePath(`/annonces/${annonceId}`);
  revalidatePath("/candidatures");
  return {};
}
