"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { BUCKET_PIECES, piecesPourEnvoi, prolongerPieces, verifierCible } from "./data";

export async function supprimerPiece(id: string): Promise<{ error?: string }> {
  const admin = createAdminClient();
  const { data: piece } = await admin.from("pieces_jointes").select("id, chemin, template_id, journee_id").eq("id", id).maybeSingle();
  if (!piece) return { error: "Fichier introuvable." };
  const droit = await verifierCible({ templateId: piece.template_id, journeeId: piece.journee_id });
  if (droit.error) return { error: droit.error };
  const { error: storageError } = await admin.storage.from(BUCKET_PIECES).remove([piece.chemin]);
  if (storageError) return { error: "Suppression du fichier impossible, réessaie." };
  const { error } = await admin.from("pieces_jointes").delete().eq("id", id);
  if (error) return { error: "Suppression impossible, réessaie." };
  revalidatePath("/modeles");
  revalidatePath("/bookings/documents");
  return {};
}

// Après un envoi par texto (qui part du navigateur ou du relais) : les fichiers restent 3 semaines de plus.
export async function prolongerPiecesEnvoi(ids: string[]): Promise<void> {
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 20) return;
  const { pieces, error } = await piecesPourEnvoi(ids.filter((id) => typeof id === "string"), null);
  if (!error) await prolongerPieces(pieces.map((p) => p.id));
}
