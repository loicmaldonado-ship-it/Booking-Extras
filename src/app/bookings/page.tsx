import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { Card, Badge } from "@/components/ui/card";
import { getJournees } from "@/lib/bookings/journees";
import { deleteJournee } from "@/lib/bookings/actions";
import { CalendrierJournees } from "@/components/bookings/calendrier-journees";
import { formatDateLong, formatDayMonth } from "@/lib/format-date";
import { getCurrentProjetId } from "@/lib/projet-context";
import { ProjetPicker } from "@/components/bookings/projet-picker";
import { JourneeDeleteButton } from "@/components/bookings/journee-delete-button";
import { getCurrentProfile, getAccessibleProjetIds, idsOrNone } from "@/lib/auth/session";
import { isOwner } from "@/lib/auth/owner";
import { getLiens } from "@/lib/validation/data";
import { getSiteOrigin } from "@/lib/partage/data";
import { LiensValidation } from "@/components/validation/liens-validation";
import { getReserve } from "@/lib/reserve/data";
import { ReservePanel } from "@/components/bookings/reserve-panel";
import { EnteteProjet } from "@/components/bookings/entete-projet";
import { ongletBookings } from "@/components/bookings/onglets-bookings";

export const dynamic = "force-dynamic";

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

  const { data: projet } = await supabase
    .from("projets")
    .select("nom, confidentiel, lieu, date_debut, date_fin")
    .eq("id", currentProjetId)
    .single();

  if (!projet) {
    // Projet supprimé entre-temps : on retombe sur le choix de projet.
    return <ProjetPicker projets={await accessibleProjets()} />;
  }

  const onglet = ongletBookings(params.onglet);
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

  const journees = await getJournees(currentProjetId);

  return (
    <div className="flex flex-col gap-6">
      {entete}

      <Card className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Journées de tournage</h2>
        <p className="text-sm text-text-muted">
          Clique une journée pour son tableau de bord : bookings, message, essayage, covoiturage, documents.
        </p>
        <div className="flex flex-wrap gap-3">
          {journees.map((j) => (
            <div key={j.id} className="relative">
              {j.total === 0 && <JourneeDeleteButton journeeId={j.id} action={deleteJournee} />}
              <Link
                href={`/bookings/documents?projet_id=${j.projet_id}&date=${j.date}`}
                className="flex aspect-square w-52 flex-col items-center justify-center gap-2 rounded-2xl border border-border bg-ink px-3 text-center transition-colors hover:border-coral/60"
              >
                <span className="text-xs font-medium uppercase tracking-wide text-text-muted">J{j.numero}</span>
                <span className="text-base font-semibold uppercase leading-tight">{formatDateLong(j.date)}</span>
                {j.pdt_vers && <Badge tone="danger">PDT modifié → {formatDayMonth(j.pdt_vers)}</Badge>}
                {j.total_requis ? (
                  <Badge tone={j.actifs >= j.total_requis ? "turquoise" : "yellow"}>
                    {j.actifs}/{j.total_requis}
                  </Badge>
                ) : (
                  <Badge tone={j.confirmes > 0 ? "turquoise" : "default"}>{j.total} au total</Badge>
                )}
                <div className="flex gap-1.5">
                  <Badge tone="turquoise">{j.confirmes} confirmé·e{j.confirmes > 1 ? "s" : ""}</Badge>
                  <Badge tone="yellow">{j.per} PER</Badge>
                </div>
                <div className="flex gap-1.5">
                  <Badge>{j.hommes} H</Badge>
                  <Badge>{j.femmes} F</Badge>
                  {j.nonBinaires > 0 && <Badge>{j.nonBinaires} NB</Badge>}
                </div>
              </Link>
            </div>
          ))}

        </div>
        <CalendrierJournees
          projetId={currentProjetId}
          existantes={Object.fromEntries(journees.map((j) => [j.date, j.numero]))}
          debutProjet={projet.date_debut}
          finProjet={projet.date_fin}
          aujourdhui={new Date().toISOString().slice(0, 10)}
        />
        {journees.length === 0 && (
          <p className="text-sm text-text-muted">Aucune journée pour l&apos;instant sur ce projet.</p>
        )}
      </Card>

    </div>
  );
}
