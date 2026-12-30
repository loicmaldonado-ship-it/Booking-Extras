import { createAdminClient } from "@/lib/supabase/admin";
import { ProjetPicker } from "@/components/bookings/projet-picker";
import { EnteteProjet, prechargerEnteteProjet } from "@/components/bookings/entete-projet";
import { EssayagesProjet } from "@/components/essayages/essayages-projet";
import { getCurrentProjetId } from "@/lib/projet-context";
import { getCurrentProfile, getAccessibleProjetIds, idsOrNone } from "@/lib/auth/session";
import { isOwner } from "@/lib/auth/owner";

export const dynamic = "force-dynamic";
// Titre de l'onglet du navigateur (30/12/2026).
export const metadata = { title: "Essayages" };

export default async function EssayagesPage({
  searchParams,
}: {
  searchParams: Promise<{ switch?: string }>;
}) {
  const params = await searchParams;
  const supabase = createAdminClient();
  const currentProjetId = await getCurrentProjetId();
  const profile = await getCurrentProfile();
  const accessibleIds = profile ? await getAccessibleProjetIds(profile) : null;

  async function accessibleProjets() {
    let q = supabase.from("projets").select("id, nom, confidentiel").eq("archive", false).order("nom");
    if (accessibleIds !== null) q = q.in("id", idsOrNone(accessibleIds));
    const { data } = await q;
    return data ?? [];
  }

  if (!currentProjetId || params.switch) {
    return <ProjetPicker projets={await accessibleProjets()} redirectTo="/essayages" sectionLabel="Essayages" />;
  }
  if (!isOwner(profile) && accessibleIds !== null && !accessibleIds.includes(currentProjetId)) {
    return <ProjetPicker projets={await accessibleProjets()} redirectTo="/essayages" sectionLabel="Essayages" />;
  }

  prechargerEnteteProjet(currentProjetId, profile);
  const { data: projet } = await supabase
    .from("projets")
    .select("nom, confidentiel, lieu, date_debut, date_fin")
    .eq("id", currentProjetId)
    .single();

  if (!projet) {
    return <ProjetPicker projets={await accessibleProjets()} redirectTo="/essayages" sectionLabel="Essayages" />;
  }

  return (
    <div className="flex flex-col gap-6">
      <EnteteProjet projetId={currentProjetId} projet={projet} actif="essayages" />
      <EssayagesProjet projetId={currentProjetId} projetNom={projet.nom} />
    </div>
  );
}
