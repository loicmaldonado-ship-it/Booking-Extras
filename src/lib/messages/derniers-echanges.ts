import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { enLots } from "@/lib/supabase/par-lots";
import type { DernierEchange } from "@/lib/messages/dernier-echange-regles";

// Le dernier échange de chaque personne sur ce projet (une ligne par personne, calculée par la base). Confort
// d'affichage : une lecture ratée n'empêche pas la page de s'ouvrir.
export async function derniersEchanges(projetId: string, figurantIds: string[]): Promise<Map<string, DernierEchange>> {
  const supabase = createAdminClient();
  const lots = await Promise.all(
    enLots(figurantIds, 500).map((lot) => supabase.rpc("derniers_echanges", { p_projet: projetId, p_figurants: lot }))
  );
  const lignes = lots.flatMap((l) => (l.data ?? []) as (DernierEchange & { figurant_id: string })[]);
  return new Map(lignes.map(({ figurant_id, ...e }) => [figurant_id, e]));
}
