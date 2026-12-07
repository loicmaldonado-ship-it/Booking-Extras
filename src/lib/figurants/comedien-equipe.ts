import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";

type Admin = ReturnType<typeof createAdminClient>;

// Une fiche avec compte castée comme comédien·ne par une équipe devient privée à cette équipe (07/12/2026) :
// les autres équipes ne la voient plus dans la base commune. `oui = false` la retire (case décochée sur la fiche).
// Passe par une fonction de la base réservée au serveur (migration 20261207000003_comedien_prive_equipe).
export async function marquerComedienEquipe(supabase: Admin, figurantId: string, equipeId: string | null, oui = true): Promise<void> {
  if (!equipeId) return;
  await supabase.rpc("marquer_comedien_equipe", { p_figurant: figurantId, p_equipe: equipeId, p_oui: oui });
}
