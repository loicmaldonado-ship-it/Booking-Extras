"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { validateImageUpload } from "@/lib/media/validate-upload";
import { checkProjetAccess } from "@/lib/auth/session";

const BUCKET = "annonce-medias";

// Image du projet, pour sa carte (page Projets, choix du projet). L'ancienne image est retirée du stockage.
export async function updateProjetImage(projetId: string, formData: FormData) {
  const accessError = await checkProjetAccess(projetId);
  if (accessError) return { error: accessError };

  const photo = formData.get("photo");
  if (!(photo instanceof File) || photo.size === 0) return { error: "Choisis une image." };
  const validated = await validateImageUpload(photo);
  if (validated.error) return { error: validated.error };

  const supabase = createAdminClient();
  const { data: avant } = await supabase.from("projets").select("image_storage_path").eq("id", projetId).maybeSingle();
  const path = `projet/${projetId}/image-${crypto.randomUUID()}.${validated.extension}`;
  const { error: uploadError } = await supabase.storage.from(BUCKET).upload(path, photo, { contentType: validated.mimeType, upsert: false });
  if (uploadError) return { error: uploadError.message };

  const { error } = await supabase.from("projets").update({ image_storage_path: path }).eq("id", projetId);
  if (error) {
    await supabase.storage.from(BUCKET).remove([path]);
    return { error: error.message };
  }
  if (avant?.image_storage_path) await supabase.storage.from(BUCKET).remove([avant.image_storage_path]);

  revalidatePath("/projets");
  revalidatePath(`/projets/${projetId}`);
  return { success: true as const };
}

export async function removeProjetImage(projetId: string) {
  const accessError = await checkProjetAccess(projetId);
  if (accessError) return { error: accessError };

  const supabase = createAdminClient();
  const { data: avant } = await supabase.from("projets").select("image_storage_path").eq("id", projetId).maybeSingle();
  const { error } = await supabase.from("projets").update({ image_storage_path: null }).eq("id", projetId);
  if (error) return { error: error.message };
  if (avant?.image_storage_path) await supabase.storage.from(BUCKET).remove([avant.image_storage_path]);

  revalidatePath("/projets");
  revalidatePath(`/projets/${projetId}`);
  return { success: true as const };
}
