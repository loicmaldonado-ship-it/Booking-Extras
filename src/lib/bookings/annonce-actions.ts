"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkProjetAccess } from "@/lib/auth/session";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// « ✓ Déjà prévenu·es » : ces personnes ont su le changement autrement (téléphone, plateau). Leur carte ne le signale
// plus, jusqu'au prochain changement. Aucun message ne part.
export async function marquerPrevenus(projetId: string, bookingIds: string[]): Promise<{ error?: string }> {
  if (!UUID.test(projetId)) return { error: "Projet introuvable." };
  const refus = await checkProjetAccess(projetId);
  if (refus) return { error: refus };
  const ids = [...new Set(bookingIds)];
  if (ids.length === 0 || ids.length > 500 || ids.some((id) => !UUID.test(id))) return { error: "Sélection invalide." };
  const supabase = createAdminClient();
  const { data: lus, error } = await supabase.from("bookings").select("id").eq("projet_id", projetId).in("id", ids);
  if (error || !lus || lus.length !== ids.length) return { error: "La journée a changé entre-temps. Actualise la page." };
  const { error: ecriture } = await supabase.rpc("annonce_a_jour", { p_bookings: ids });
  if (ecriture) return { error: "Impossible de l'enregistrer. Réessaie." };
  revalidatePath("/bookings/documents");
  return {};
}
