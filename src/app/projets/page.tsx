import { createAdminClient } from "@/lib/supabase/admin";
import { ButtonLink } from "@/components/ui/button";
import type { Projet } from "@/lib/projets/types";
import { getCurrentProfile, getAccessibleProjetIds, idsOrNone } from "@/lib/auth/session";
import { Clapperboard } from "lucide-react";
import { aujourdhuiIsoParis } from "@/lib/format-date";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { getAnnoncePhotoUrl } from "@/lib/projets/annonce-photo";
import { imageProjet, type ProjetCarte } from "@/lib/projets/rangement";
import { GrilleProjets } from "@/components/projets/grille-projets";

export const dynamic = "force-dynamic";

function compter(lignes: { projet_id: string }[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const l of lignes) m.set(l.projet_id, (m.get(l.projet_id) ?? 0) + 1);
  return m;
}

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
  const ids = projets.map((p) => p.id);

  // Chiffres de chaque carte : trois lectures pour toute la page, quel que soit le nombre de projets.
  const [annonces, roles, journees, modeles] = ids.length
    ? await Promise.all([
        fetchAll<{ projet_id: string }>((de, a) =>
          supabase.from("annonces").select("projet_id").in("projet_id", ids).eq("statut", "ouverte").eq("en_ligne", true).order("id").range(de, a)
        ),
        fetchAll<{ projet_id: string }>((de, a) => supabase.from("casting_roles").select("projet_id").in("projet_id", ids).order("id").range(de, a)),
        fetchAll<{ projet_id: string }>((de, a) =>
          supabase.from("journees").select("projet_id").in("projet_id", ids).gte("date", aujourdhui).order("id").range(de, a)
        ),
        supabase.from("document_templates").select("projet_id, logo_storage_path, accent_color").in("projet_id", ids),
      ])
    : [{ data: [] }, { data: [] }, { data: [] }, { data: [] }];
  const nbAnnonces = compter(annonces.data ?? []);
  const nbRoles = compter(roles.data ?? []);
  const nbJournees = compter(journees.data ?? []);
  const modele = new Map(
    ((modeles.data ?? []) as { projet_id: string; logo_storage_path: string | null; accent_color: string | null }[]).map((m) => [m.projet_id, m])
  );

  const cartes: ProjetCarte[] = projets.map((p) => {
    const m = modele.get(p.id);
    return {
      id: p.id,
      nom: p.nom,
      type: p.type,
      realisateur: p.realisateur,
      societe_production: p.societe_production,
      diffuseur: p.diffuseur,
      confidentiel: p.confidentiel,
      nom_code: p.nom_code,
      date_debut: p.date_debut,
      date_fin: p.date_fin,
      lieu: p.lieu,
      archive: p.archive,
      image: imageProjet({
        image: getAnnoncePhotoUrl(supabase, p.image_storage_path),
        logo: m?.logo_storage_path ? supabase.storage.from("document-templates").getPublicUrl(m.logo_storage_path).data.publicUrl : null,
        photoAnnonces: getAnnoncePhotoUrl(supabase, p.annonce_photo_storage_path),
      }),
      couleur: m?.accent_color ?? null,
      annoncesEnLigne: nbAnnonces.get(p.id) ?? 0,
      roles: nbRoles.get(p.id) ?? 0,
      journeesAVenir: nbJournees.get(p.id) ?? 0,
    };
  });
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
