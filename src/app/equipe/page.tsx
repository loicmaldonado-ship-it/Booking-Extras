import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentProfile, getAccessibleProjetIds, idsOrNone } from "@/lib/auth/session";
import { aAccesComplet } from "@/lib/auth/owner";
import { getMyTeamPresence } from "@/lib/auth/team-presence";
import { Card } from "@/components/ui/card";
import { Users } from "lucide-react";
import { EquipeCartes } from "@/components/equipe/equipe-cartes";
import { ReglagesMails } from "@/components/equipe/reglages-mails";
import { regrouperEquipe, type Invitation } from "@/lib/equipe/regrouper";

export const dynamic = "force-dynamic";
// Titre de l'onglet du navigateur (30/12/2026).
export const metadata = { title: "Équipe" };

export default async function EquipePage() {
  const profile = await getCurrentProfile();

  if (!profile || profile.role !== "chef") {
    return (
      <div className="flex flex-col gap-6">
        <h1 className="text-3xl font-semibold">Équipe</h1>
        <Card>
          <p className="text-sm text-text-muted">Cette page est réservée au·à la chef·fe de casting.</p>
        </Card>
      </div>
    );
  }

  const supabase = createAdminClient();
  const accessibleIds = await getAccessibleProjetIds(profile);

  let projetsQuery = supabase.from("projets").select("id, nom").order("nom");
  if (accessibleIds !== null) projetsQuery = projetsQuery.in("id", idsOrNone(accessibleIds));

  let membresQuery = supabase
    .from("projet_membres")
    .select("id, created_at, projets(id, nom), profiles(id, email, nom, sections_autorisees)")
    .order("created_at", { ascending: false });
  if (accessibleIds !== null) membresQuery = membresQuery.in("projet_id", idsOrNone(accessibleIds));

  const [{ data: projets }, { data: membresRaw }, teamPresence, { data: myProfile }] = await Promise.all([
    projetsQuery,
    membresQuery.returns<Invitation[]>(),
    getMyTeamPresence(profile),
    supabase
      .from("profiles")
      .select("gmail_smtp_user, email_espace_perso_template, email_magic_link_template")
      .eq("id", profile.id)
      .maybeSingle(),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="flex items-center gap-2 text-3xl font-semibold"><Users size={28} strokeWidth={1.75} />Équipe</h1>
        <p className="mt-1 text-text-muted">
          Invite des assistant·es sur des projets précis. Une invitation par projet, que tu peux retirer à tout moment.
        </p>
      </div>

      <EquipeCartes
        personnes={regrouperEquipe(teamPresence, membresRaw ?? [])}
        projets={projets ?? []}
        peutRevoquer={aAccesComplet(profile)}
      />

      <ReglagesMails
        gmailUser={myProfile?.gmail_smtp_user ?? null}
        espacePerso={myProfile?.email_espace_perso_template ?? null}
        magicLink={myProfile?.email_magic_link_template ?? null}
      />
    </div>
  );
}
