import type { createAdminClient } from "@/lib/supabase/admin";

type Admin = ReturnType<typeof createAdminClient>;

// Une personne = une seule fiche (07/12/2026). Si l'email donné est déjà celui d'une fiche avec compte, c'est cette
// fiche qu'on reprend (cochée « aussi comédien·ne ») au lieu de créer une fiche comédien·ne en double dans la base
// privée. La base refuse d'ailleurs ce doublon (migration 20261207000002_garde_fou_fiche_comedien).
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
  if (!data) return null;
  await supabase.from("figurants").update({ aussi_comedien: true }).eq("id", data.id).eq("aussi_comedien", false);
  return data;
}
