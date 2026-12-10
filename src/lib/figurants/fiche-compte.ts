import type { createAdminClient } from "@/lib/supabase/admin";

type Admin = ReturnType<typeof createAdminClient>;

// Une personne = une seule fiche (07/12/2026). Si l'email donné est déjà celui d'une fiche avec compte, c'est
// cette fiche qu'on reprend au lieu de créer une fiche comédien·ne en double dans la base privée — la base refuse
// d'ailleurs ce doublon (migration 20261207000002). Depuis le 10/12/2026 une fiche avec compte est visible de
// toutes les équipes, même castée par une autre : elle est donc toujours reprise.
// L'appelant la marque comédien·ne de l'équipe (marquerComedienEquipe) si le rôle est un « cachet rôle ».
export async function ficheAvecCompteParEmail(supabase: Admin, email: string): Promise<{ id: string; prenom: string } | null> {
  if (!email) return null;
  const { data } = await supabase
    .from("figurants")
    .select("id, prenom")
    .eq("acces_compte", true)
    .eq("est_comedien", false)
    .ilike("email", email.replace(/[\\%_]/g, "\\$&"))
    .limit(1)
    .maybeSingle<{ id: string; prenom: string }>();
  return data ? { id: data.id, prenom: data.prenom } : null;
}
