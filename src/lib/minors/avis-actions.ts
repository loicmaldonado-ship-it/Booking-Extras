"use server";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { staffDossier } from "@/lib/minors/dossiers";
import { todayInParis } from "@/lib/minors/model";
import { commissionPassee, type AvisCommission } from "@/lib/minors/seize-ans-regles";

// Avis de la commission DRIEETS sur un dossier (30/12/2026) : se note une fois la commission passée, se retire en
// recliquant. Mêmes droits que le reste du dossier (section Mineurs + accès au projet).
export async function noterAvisCommission(dossierId: string, avis: AvisCommission | null): Promise<{ error?: string }> {
  if (avis !== null && avis !== "favorable" && avis !== "defavorable") return { error: "Avis inconnu." };
  const acces = await staffDossier(dossierId);
  if (!acces) return { error: "Non autorisé." };
  if (avis !== null && !commissionPassee(acces.dossier.commission_date, todayInParis()))
    return { error: "La commission n’est pas encore passée : l’avis se note à partir du jour de la réunion." };
  const { error } = await createAdminClient().from("minor_dossiers").update({ commission_avis: avis }).eq("id", dossierId);
  if (error) return { error: "L’avis n’a pas pu être enregistré. Réessaie." };
  revalidatePath(`/projets/${acces.dossier.projet_id}/mineurs`);
  revalidatePath("/bookings");
  revalidatePath(`/figurants/${acces.dossier.figurant_id}`);
  return {};
}
