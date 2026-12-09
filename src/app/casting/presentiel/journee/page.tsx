import { createAdminClient } from "@/lib/supabase/admin";
import { ButtonLink } from "@/components/ui/button";
import { BandeauProjet } from "@/components/projets/bandeau-projet";
import { requireProjetAccess } from "@/lib/auth/session";
import { JourneePresentielContenu } from "@/components/casting-presentiel/journee-contenu";

export const dynamic = "force-dynamic";

// Page d'une journée (lien direct). Depuis le Casting, la même chose s'ouvre en fenêtre (?journee=…).
export default async function CastingPresentielJourneePage({
  searchParams,
}: {
  searchParams: Promise<{ projet_id?: string; date?: string }>;
}) {
  const { projet_id, date } = await searchParams;

  if (!projet_id || !date) {
    return <p className="text-text-muted">Choisis un projet et une date.</p>;
  }
  await requireProjetAccess(projet_id);
  const { data: projet } = await createAdminClient().from("projets").select("nom").eq("id", projet_id).single();

  return (
    <div className="flex flex-col gap-6">
      <BandeauProjet
        surtitre={
          <>
            <ButtonLink variant="ghost" taille="petit" className="normal-case tracking-normal" href={`/casting?journee=${date}`}>
              ← Casting
            </ButtonLink>
            📅 Journée de casting
          </>
        }
        nom={projet?.nom ?? ""}
      />
      <JourneePresentielContenu
        projetId={projet_id}
        date={date}
        lienJour={(d) => `/casting/presentiel/journee?projet_id=${projet_id}&date=${d}`}
      />
    </div>
  );
}
