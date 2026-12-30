import { createAdminClient } from "@/lib/supabase/admin";
import { ButtonLink } from "@/components/ui/button";
import type { Projet } from "@/lib/projets/types";
import { getCurrentProfile, getAccessibleProjetIds, idsOrNone } from "@/lib/auth/session";
import { Clapperboard } from "lucide-react";
import { aujourdhuiIsoParis } from "@/lib/format-date";
import { chargerCartesProjets } from "@/lib/projets/cartes";
import { GrilleProjets } from "@/components/projets/grille-projets";

export const dynamic = "force-dynamic";
// Titre de l'onglet du navigateur (30/12/2026).
export const metadata = { title: "Projets" };

export default async function ProjetsPage() {
  const supabase = createAdminClient();
  const profile = await getCurrentProfile();
  const accessibleIds = profile ? await getAccessibleProjetIds(profile) : null;
  const isChef = profile?.role === "chef";
  const aujourdhui = aujourdhuiIsoParis();

  let query = supabase.from("projets").select("*").order("nom");
  if (accessibleIds !== null) query = query.in("id", idsOrNone(accessibleIds));
  const { data, error } = await query.returns<Projet[]>();
  const projets = data ?? [];
  const cartes = await chargerCartesProjets(supabase, projets, aujourdhui);
  const nbActifs = cartes.filter((p) => !p.archive).length;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-3xl font-semibold"><Clapperboard size={28} strokeWidth={1.75} />Projets</h1>
          <p className="mt-1 text-text-muted">
            {nbActifs} projet{nbActifs > 1 ? "s" : ""} en cours
          </p>
        </div>
        {isChef && <ButtonLink href="/projets/nouveau">+ Nouveau projet</ButtonLink>}
      </div>

      {error && (
        <div className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error.message}
        </div>
      )}

      <GrilleProjets projets={cartes} aujourdhui={aujourdhui} />
    </div>
  );
}
