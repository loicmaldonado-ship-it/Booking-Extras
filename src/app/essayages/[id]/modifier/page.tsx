import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { EssayageForm } from "@/components/essayages/essayage-form";
import { BackLink } from "@/components/ui/back-link";
import { updateEssayage } from "@/lib/essayages/actions";
import type { Essayage } from "@/lib/essayages/types";
import { getCurrentProfile, getAccessibleProjetIds, idsOrNone, requireProjetAccess } from "@/lib/auth/session";
import { comedienPoolClause } from "@/lib/figurants/comedien-privacy";
import { completerChoix } from "@/lib/figurants/choix";
import { fetchAll } from "@/lib/supabase/fetch-all";

export default async function ModifierEssayagePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = createAdminClient();
  const profile = await getCurrentProfile();
  const accessibleIds = profile ? await getAccessibleProjetIds(profile) : null;

  let projetsQuery = supabase.from("projets").select("id, nom").order("nom");
  if (accessibleIds !== null) projetsQuery = projetsQuery.in("id", idsOrNone(accessibleIds));

  // Liste soumise à la RLS (SEC-04/CAN-02) : profils sans compte et comédien·nes de la base privée des autres équipes exclus.
  // Une requête neuve par paquet : .range() sur une requête partagée faisait lire la même plage à tous les paquets.
  const clientRls = await createServerSupabaseClient();
  const comedienClause = comedienPoolClause(profile);
  const figurantsQuery = () => {
    const q = clientRls.from("figurants").select("id, prenom, nom").order("nom").order("prenom").order("id");
    return comedienClause ? q.or(comedienClause) : q;
  };

  const [{ data: essayage }, { data: figurantsRls }, { data: projets }] = await Promise.all([
    supabase.from("essayages").select("*").eq("id", id).single<Essayage>(),
    fetchAll((a, b) => figurantsQuery().range(a, b)),
    projetsQuery,
  ]);
  const figurants = await completerChoix(figurantsRls, profile, (c) => ({ id: c.id, prenom: c.prenom, nom: c.nom }));

  if (!essayage) notFound();
  await requireProjetAccess(essayage.projet_id);

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <BackLink href={`/essayages/${id}`} label="Retour à l'essayage" />

      <div>
        <h1 className="text-3xl font-semibold">Modifier l&apos;essayage</h1>
      </div>
      <EssayageForm
        action={updateEssayage.bind(null, id)}
        essayage={essayage}
        figurants={figurants ?? []}
        projets={projets ?? []}
      />
    </div>
  );
}
