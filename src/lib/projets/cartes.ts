import type { createAdminClient } from "@/lib/supabase/admin";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { getAnnoncePhotoUrl } from "@/lib/projets/annonce-photo";
import { imageProjet, type ProjetCarte } from "@/lib/projets/rangement";
import type { Projet } from "@/lib/projets/types";

type Admin = ReturnType<typeof createAdminClient>;

function compter(lignes: { projet_id: string }[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const l of lignes) m.set(l.projet_id, (m.get(l.projet_id) ?? 0) + 1);
  return m;
}

// Cartes de projets (page Projets, choix du projet, fiche projet) : image, couleur et, sur demande, les trois chiffres
// (annonces en ligne, rôles au casting, journées à venir). Quatre lectures au plus, quel que soit le nombre de projets.
export async function chargerCartesProjets(
  supabase: Admin,
  projets: Projet[],
  aujourdhui: string,
  options: { chiffres: boolean } = { chiffres: true }
): Promise<ProjetCarte[]> {
  const ids = projets.map((p) => p.id);
  if (ids.length === 0) return [];
  const vide = { data: [] as { projet_id: string }[] };
  const [modeles, annonces, roles, journees] = await Promise.all([
    supabase.from("document_templates").select("projet_id, logo_storage_path, accent_color").in("projet_id", ids),
    options.chiffres
      ? fetchAll<{ projet_id: string }>((de, a) =>
          supabase.from("annonces").select("projet_id").in("projet_id", ids).eq("statut", "ouverte").eq("en_ligne", true).order("id").range(de, a)
        )
      : vide,
    options.chiffres
      ? fetchAll<{ projet_id: string }>((de, a) => supabase.from("casting_roles").select("projet_id").in("projet_id", ids).order("id").range(de, a))
      : vide,
    options.chiffres
      ? fetchAll<{ projet_id: string }>((de, a) =>
          supabase.from("journees").select("projet_id").in("projet_id", ids).gte("date", aujourdhui).order("id").range(de, a)
        )
      : vide,
  ]);
  const nbAnnonces = compter(annonces.data ?? []);
  const nbRoles = compter(roles.data ?? []);
  const nbJournees = compter(journees.data ?? []);
  const modele = new Map(
    ((modeles.data ?? []) as { projet_id: string; logo_storage_path: string | null; accent_color: string | null }[]).map((m) => [m.projet_id, m])
  );

  return projets.map((p) => {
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
}
