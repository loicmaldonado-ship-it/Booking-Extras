"use server";

import { createAdminClient } from "@/lib/supabase/admin";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Lien « 👍 Bien reçu » de la convocation au casting présentiel (page publique, sans compte) : la personne confirme
// d'un clic sur la page — jamais à l'ouverture du lien (les antivirus de messagerie ouvrent les liens tout seuls).
export async function confirmerConvocationPresentiel(token: string): Promise<{ error?: string }> {
  if (typeof token !== "string" || !UUID.test(token)) return { error: "Lien invalide." };
  const supabase = createAdminClient();
  const { data: ligne, error } = await supabase
    .from("casting_presentiel_entries")
    .select("id, reponse_recue_le")
    .eq("reponse_token", token)
    .maybeSingle<{ id: string; reponse_recue_le: string | null }>();
  if (error) return { error: "Impossible de vérifier le lien. Réessaie." };
  if (!ligne) return { error: "Lien invalide ou expiré." };
  if (!ligne.reponse_recue_le) {
    const { error: majError } = await supabase
      .from("casting_presentiel_entries")
      .update({ reponse_recue_le: new Date().toISOString() })
      .eq("id", ligne.id);
    if (majError) return { error: "Impossible d'enregistrer la confirmation. Réessaie." };
  }
  return {};
}
