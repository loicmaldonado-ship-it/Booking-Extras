import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { todayInParis } from "@/lib/minors/model";
import { etatDossier, type AvisCommission, type DossierMineur } from "@/lib/minors/seize-ans-regles";

// État des dossiers mineurs (30/12/2026) pour la fiche et la journée de Bookings : seulement « ouvert ou non »,
// « complet ou non » et la date de commission — jamais les pièces ni les représentants. La table est fermée aux
// comptes : chaque appelant a déjà vérifié l'accès au projet (ou passe la liste des projets visibles).

// Dossiers ouverts d'un projet pour ces profils : profil → date de commission et avis rendu.
export async function dossiersOuverts(
  projetId: string,
  figurantIds: string[]
): Promise<Map<string, { commission: string | null; avis: AvisCommission | null }>> {
  if (figurantIds.length === 0) return new Map();
  const { data } = await createAdminClient()
    .from("minor_dossiers")
    .select("figurant_id, commission_date, commission_avis")
    .eq("projet_id", projetId)
    .in("figurant_id", figurantIds)
    .returns<{ figurant_id: string; commission_date: string | null; commission_avis: AvisCommission | null }[]>();
  return new Map((data ?? []).map((d) => [d.figurant_id, { commission: d.commission_date, avis: d.commission_avis }]));
}

export type DossierDuProfil = DossierMineur & { projetId: string; projetNom: string };

// Tous les dossiers d'un profil, sur les projets que la personne connectée peut voir (null = tous).
export async function dossiersDuProfil(figurantId: string, projetsVisibles: string[] | null): Promise<DossierDuProfil[]> {
  if (projetsVisibles !== null && projetsVisibles.length === 0) return [];
  const admin = createAdminClient();
  let lecture = admin
    .from("minor_dossiers")
    .select("projet_id, commission_date, commission_avis, tournage_debut, projets(nom, nom_code)")
    .eq("figurant_id", figurantId);
  if (projetsVisibles !== null) lecture = lecture.in("projet_id", projetsVisibles);
  const { data } = await lecture.returns<
    { projet_id: string; commission_date: string | null; commission_avis: AvisCommission | null; tournage_debut: string | null; projets: { nom: string; nom_code: string | null } | null }[]
  >();
  const aujourdhui = todayInParis();
  const liste = await Promise.all(
    (data ?? []).map(async (d) => {
      const { data: complet } = await admin.rpc("minor_dossier_complete", {
        p_project: d.projet_id,
        p_child: figurantId,
        p_date: d.tournage_debut ?? aujourdhui,
      });
      return {
        projetId: d.projet_id,
        projetNom: d.projets?.nom_code || d.projets?.nom || "Projet",
        etat: etatDossier(true, complet === true),
        commission: d.commission_date,
        avis: d.commission_avis,
      };
    })
  );
  return liste.sort((a, b) => a.projetNom.localeCompare(b.projetNom, "fr"));
}
