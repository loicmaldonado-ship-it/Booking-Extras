import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";

type Admin = ReturnType<typeof createAdminClient>;

// Une fiche avec compte castée dans un rôle par une équipe est notée « comédien·ne de cette équipe » : son onglet
// Comédien·nes, son badge, l'agent sur la fiche. Elle reste visible des autres équipes dans la base commune
// (10/12/2026 ; du 07/12 au 10/12 elle leur était cachée). `oui = false` la retire (case décochée sur la fiche).
// Passe par une fonction de la base réservée au serveur (migration 20261207000003_comedien_prive_equipe).
export async function marquerComedienEquipe(supabase: Admin, figurantId: string, equipeId: string | null, oui = true): Promise<void> {
  if (!equipeId) return;
  await supabase.rpc("marquer_comedien_equipe", { p_figurant: figurantId, p_equipe: equipeId, p_oui: oui });
}
