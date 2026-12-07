import type { createAdminClient } from "@/lib/supabase/admin";

type Admin = ReturnType<typeof createAdminClient>;

// Une personne = une seule fiche (07/12/2026). Si l'email donné est déjà celui d'une fiche avec compte que
// l'équipe peut voir (base commune, ou privée à cette équipe), c'est cette fiche qu'on reprend au lieu de créer
// une fiche comédien·ne en double dans la base privée — la base refuse d'ailleurs ce doublon (migration
// 20261207000002). Une fiche privée à une autre équipe n'est jamais reprise : l'équipe garde sa propre fiche.
// L'appelant la marque comédien·ne de l'équipe (marquerComedienEquipe) si le rôle est un « cachet rôle ».
export async function ficheAvecCompteParEmail(supabase: Admin, email: string, equipeId: string | null): Promise<{ id: string; prenom: string } | null> {
  if (!email) return null;
  const { data } = await supabase
    .from("figurants")
    .select("id, prenom, equipes_comedien")
    .eq("acces_compte", true)
    .eq("est_comedien", false)
    .ilike("email", email.replace(/[\\%_]/g, "\\$&"))
    .limit(1)
    .maybeSingle<{ id: string; prenom: string; equipes_comedien: string[] | null }>();
  if (!data) return null;
  if (data.equipes_comedien && !(equipeId && data.equipes_comedien.includes(equipeId))) return null;
  return { id: data.id, prenom: data.prenom };
}
