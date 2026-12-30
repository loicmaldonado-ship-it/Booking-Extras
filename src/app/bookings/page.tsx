import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { Card } from "@/components/ui/card";
import { getJournees } from "@/lib/bookings/journees";
import { CalendrierJournees } from "@/components/bookings/calendrier-journees";
import { journeeParDefaut } from "@/lib/bookings/journee-par-defaut";
import { aujourdhuiIsoParis } from "@/lib/format-date";
import { getCurrentProjetId } from "@/lib/projet-context";
import { ProjetPicker } from "@/components/bookings/projet-picker";
import { getCurrentProfile, getAccessibleProjetIds, idsOrNone } from "@/lib/auth/session";
import { isOwner } from "@/lib/auth/owner";
import { getLiens } from "@/lib/validation/data";
import { getSiteOrigin } from "@/lib/partage/data";
import { LiensValidation } from "@/components/validation/liens-validation";
import { getReserve } from "@/lib/reserve/data";
import { ReservePanel } from "@/components/bookings/reserve-panel";
import { EnteteProjet, prechargerEnteteProjet } from "@/components/bookings/entete-projet";
import { ongletBookings } from "@/components/bookings/onglets-bookings";

export const dynamic = "force-dynamic";
// Titre de l'onglet du navigateur (30/12/2026).
export const metadata = { title: "Bookings" };

type SearchParams = {
  switch?: string;
  onglet?: string;
};

export default async function BookingsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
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
    return <ProjetPicker projets={await accessibleProjets()} />;
  }

  if (!isOwner(profile) && accessibleIds !== null && !accessibleIds.includes(currentProjetId)) {
    // Accès révoqué (ou jamais accordé) entre-temps : retour au choix de projet.
    // Le compte propriétaire garde un accès direct (ex. depuis /admin) même à
    // un projet qui n'est pas dans sa propre liste.
    return <ProjetPicker projets={await accessibleProjets()} />;
  }

  const onglet = ongletBookings(params.onglet);
  // Vitesse (12/12/2026) : l'accès au projet est vérifié ci-dessus ; ses journées et les compteurs de l'en-tête sont
  // demandés en même temps que sa fiche, au lieu d'attendre chacun la réponse du précédent.
  const journeesDemandees = onglet === "journees" ? getJournees(currentProjetId) : null;
  journeesDemandees?.catch(() => {});
  if (onglet !== "journees") prechargerEnteteProjet(currentProjetId, profile);
  const { data: projet } = await supabase
    .from("projets")
    .select("nom, confidentiel, lieu, date_debut, date_fin")
    .eq("id", currentProjetId)
    .single();

  if (!projet) {
    // Projet supprimé entre-temps : on retombe sur le choix de projet.
    return <ProjetPicker projets={await accessibleProjets()} />;
  }

  const entete = <EnteteProjet projetId={currentProjetId} projet={projet} actif={onglet} />;

  if (onglet === "reserve") {
    const profils = await getReserve(currentProjetId);
    return (
      <div className="flex flex-col gap-6">
        {entete}
        <p className="text-sm text-text-muted">
          {profils.length} profil{profils.length > 1 ? "s" : ""} mis de côté. Clique une photo pour l&apos;agrandir.
        </p>
        <ReservePanel profils={profils} projet={{ id: currentProjetId, nom: projet.nom }} />
      </div>
    );
  }

  if (onglet === "validation") {
    const [liensMes, origin] = await Promise.all([getLiens({ projetId: currentProjetId }), getSiteOrigin()]);
    return (
      <div className="flex flex-col gap-6">
        {entete}
        <div id="liens-mes">
          <LiensValidation
            cible={{ projetId: currentProjetId }}
            nomParDefaut={`${projet.nom} — validation`}
            liens={liensMes.liens}
            origin={origin}
          />
        </div>
      </div>
    );
  }

  const journees = await (journeesDemandees ?? getJournees(currentProjetId));

  // Bookings en une seule page (12/12/2026) : dès qu'il existe une journée, on ouvre directement la prochaine à venir
  // (ou la dernière si tout est passé). Ses onglets mènent aux autres ; « ＋ Journées » y crée les suivantes.
  const ouverture = journeeParDefaut(journees.map((j) => j.date), aujourdhuiIsoParis());
  if (ouverture) redirect(`/bookings/documents?projet_id=${currentProjetId}&date=${ouverture}`);

  return (
    <div className="flex flex-col gap-6">
      {entete}

      <Card className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Journées de tournage</h2>
        <p className="liste-vide text-sm text-text-muted">
          Aucune journée pour l&apos;instant sur ce projet. Clique les jours de tournage dans le calendrier, puis « Créer » :
          la première journée s&apos;ouvre aussitôt.
        </p>
        <CalendrierJournees
          projetId={currentProjetId}
          existantes={{}}
          debutProjet={projet.date_debut}
          finProjet={projet.date_fin}
          aujourdhui={aujourdhuiIsoParis()}
        />
      </Card>
    </div>
  );
}
