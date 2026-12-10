import { nomComplet } from "@/lib/noms";
import { notFound } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { FigurantForm } from "@/components/figurants/figurant-form";
import { BackLink } from "@/components/ui/back-link";
import { updateFigurant } from "@/lib/figurants/actions";
import type { Figurant, FigurantLien } from "@/lib/figurants/types";
import { getCurrentProfile } from "@/lib/auth/session";
import { ficheAvecContactPourFormulaire } from "@/lib/figurants/sensibles";
import { sansLienDeRole, comedienPoolIdFor, estComedienDeLEquipe, sansPartieRole, voitPartieRole } from "@/lib/figurants/comedien-privacy";

export default async function ModifierFigurantPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = createAdminClient();

  const { data: figurant } = await (await createServerSupabaseClient())
    .from("figurants")
    .select("*")
    .eq("id", id)
    .single<Figurant>();

  if (!figurant) notFound();
  const profile = await getCurrentProfile();
  const { equipes_comedien, ...ficheSansEquipes } = await ficheAvecContactPourFormulaire(
    voitPartieRole(figurant, profile) ? figurant : sansPartieRole(figurant)
  );
  const fiche: Figurant = {
    ...ficheSansEquipes,
    comedien_de_mon_equipe: estComedienDeLEquipe({ est_comedien: figurant.est_comedien, equipes_comedien }, comedienPoolIdFor(profile)),
  };

  const { data: liens } = await supabase
    .from("figurant_liens")
    .select("*")
    .eq("figurant_id", id)
    .returns<FigurantLien[]>();

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <BackLink href={`/figurants/${id}`} label="Retour au profil" />

      <div>
        <h1 className="text-3xl font-semibold">
          Modifier {nomComplet(figurant)}
        </h1>
      </div>
      <FigurantForm
        action={updateFigurant.bind(null, id)}
        figurant={fiche}
        liens={sansLienDeRole(liens ?? [], voitPartieRole(figurant, profile))}
      />
    </div>
  );
}
