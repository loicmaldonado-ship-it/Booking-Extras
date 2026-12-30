import { createAdminClient } from "@/lib/supabase/admin";
import { LiensActifs } from "@/components/partage/liens-actifs";
import { getSiteOrigin } from "@/lib/partage/data";
import { chargerLiensActifs } from "@/lib/partage/liens-actifs";
import { getCurrentProfile, getAccessibleProjetIds, idsOrNone } from "@/lib/auth/session";
import { projetNomPublic } from "@/lib/projets/types";
import { Share2 } from "lucide-react";

export const dynamic = "force-dynamic";
// Titre de l'onglet du navigateur (30/12/2026).
export const metadata = { title: "Partage" };

// Page Partage (refaite le 11/12/2026) : tous les liens ouverts, projet par projet — costume, documents, journées,
// essayages, propositions de tenues, validation, lien réal. Seuls les projets accessibles à la personne connectée.
export default async function PartagePage() {
  const supabase = createAdminClient();
  const profile = await getCurrentProfile();
  const accessibleIds = profile ? await getAccessibleProjetIds(profile) : [];
  const origin = await getSiteOrigin();

  let query = supabase.from("projets").select("id, nom, confidentiel, nom_code, archive").order("nom");
  if (accessibleIds !== null) query = query.in("id", idsOrNone(accessibleIds));

  const [{ data: projets }, liens] = await Promise.all([query, chargerLiensActifs(accessibleIds, origin)]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="flex items-center gap-2 text-3xl font-semibold">
          <Share2 size={28} strokeWidth={1.75} />
          Partage
        </h1>
        <p className="mt-1 text-text-muted">
          Tous les liens ouverts aux autres postes, sans compte : ce que chacun montre, qui l&apos;a ouvert, un aperçu de ce que voient tes collègues, et de
          quoi le régler ou le couper.
        </p>
      </div>

      <LiensActifs
        projets={(projets ?? []).map((p) => ({ id: p.id, nom: projetNomPublic(p, p.nom), archive: !!p.archive }))}
        liens={liens}
      />
    </div>
  );
}
