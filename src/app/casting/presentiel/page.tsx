import Link from "@/components/ui/lien";
import { createAdminClient } from "@/lib/supabase/admin";
import { Card, Badge } from "@/components/ui/card";
import { Button, ButtonLink } from "@/components/ui/button";
import { ProjetPicker } from "@/components/bookings/projet-picker";
import { AjouterJourneesForm } from "@/components/essayages/ajouter-journees-form";
import { getPresentielJournees } from "@/lib/casting-presentiel/journees";
import { createPresentielJournee, deletePresentielJournee } from "@/lib/casting-presentiel/actions";
import { JourneeDeleteButton } from "@/components/bookings/journee-delete-button";
import { getCurrentProjetId, setCurrentProjet } from "@/lib/projet-context";
import { getCurrentProfile, getAccessibleProjetIds, idsOrNone } from "@/lib/auth/session";
import { isOwner } from "@/lib/auth/owner";
import { formatDateLong } from "@/lib/format-date";
import { BandeauProjet } from "@/components/projets/bandeau-projet";
import { CastingOngletsNav, comptesOnglets } from "@/components/casting/casting-onglets-nav";

export const dynamic = "force-dynamic";

export default async function CastingPresentielPage({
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
    return <ProjetPicker projets={await accessibleProjets()} redirectTo="/casting/presentiel" sectionLabel="Casting présentiel" />;
  }
  if (!isOwner(profile) && accessibleIds !== null && !accessibleIds.includes(currentProjetId)) {
    return <ProjetPicker projets={await accessibleProjets()} redirectTo="/casting/presentiel" sectionLabel="Casting présentiel" />;
  }

  const { data: projet } = await supabase.from("projets").select("nom, confidentiel").eq("id", currentProjetId).single();
  if (!projet) {
    return <ProjetPicker projets={await accessibleProjets()} redirectTo="/casting/presentiel" sectionLabel="Casting présentiel" />;
  }

  const [journees, comptes] = await Promise.all([getPresentielJournees(currentProjetId), comptesOnglets(supabase, currentProjetId)]);

  return (
    <div className="flex flex-col gap-6">
      <BandeauProjet
        surtitre={
          <>
            🎬 Casting · 📅 Présentiel
            <ButtonLink variant="secondary" taille="petit" className="normal-case tracking-normal" href="/casting/presentiel?switch=1">
              Changer de projet
            </ButtonLink>
          </>
        }
        nom={projet.nom}
        infos={
          <span>
            {journees.length} journée{journees.length > 1 ? "s" : ""} de casting présentiel
          </span>
        }
        actions={
          <>
            <form action={setCurrentProjet.bind(null, currentProjetId, "/bookings")}>
              <Button type="submit" variant="secondary">
                📋 Bookings
              </Button>
            </form>
          </>
        }
      />

      <CastingOngletsNav actif="presentiel" comptes={comptes} nbJourneesPresentiel={journees.length} />

      {journees.length > 0 && (
        <Card className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Journées de casting présentiel</h2>
          <p className="text-sm text-text-muted">Clique une journée pour y ajouter des profils et organiser le planning.</p>
          <div className="flex flex-wrap gap-3">
            {journees.map((j) => (
              <div key={j.id} id={`efface-${j.id}`} className="relative">
                {j.total === 0 && <JourneeDeleteButton journeeId={j.id} action={deletePresentielJournee} />}
                <Link
                  href={`/casting/presentiel/journee?projet_id=${j.projet_id}&date=${j.date}`}
                  className="flex aspect-square w-52 flex-col items-center justify-center gap-2 rounded-2xl border border-border bg-ink px-3 text-center transition-colors hover:border-coral/60"
                >
                  <span className="text-xs font-medium uppercase tracking-wide text-text-muted">J{j.numero}</span>
                  <span className="text-base font-semibold uppercase leading-tight">{formatDateLong(j.date)}</span>
                  <Badge tone={j.confirmes > 0 ? "turquoise" : "default"}>{j.total} au total</Badge>
                  <div className="flex gap-1.5">
                    <Badge tone="turquoise">{j.confirmes} confirmé·e{j.confirmes > 1 ? "s" : ""}</Badge>
                    <Badge tone="coral">{j.valides} validé·e{j.valides > 1 ? "s" : ""}</Badge>
                  </div>
                </Link>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Ajouter des journées</h2>
        <p className="text-sm text-text-muted">
          Clique les jours voulus sur le calendrier (plusieurs à la fois, même sur des mois différents), puis
          valide une seule fois.
        </p>
        <AjouterJourneesForm
          action={createPresentielJournee.bind(null, currentProjetId)}
          existingDates={journees.map((j) => j.date)}
        />
      </Card>
    </div>
  );
}
