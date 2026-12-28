import { trierParNom } from "@/lib/noms";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCachedSignedUrls } from "@/lib/supabase/signed-urls";
import type { CastingRole, CastingEntry, CastingOnglet } from "./types";
import { partenaireDeLEntree, partenairesDuProjet } from "./partenaires";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Onglet demandé dans l'adresse d'un lien réal : un onglet existant, « aucun » (rôles sans onglet) ou rien (tout). */
export const SANS_ONGLET = "aucun";
export function ongletDemande(valeur: string | null | undefined): string | null {
  if (valeur === SANS_ONGLET) return SANS_ONGLET;
  return valeur && UUID.test(valeur) ? valeur : null;
}

// `categorie` restreint aux rôles / silhouettes / doublures (lien réal séparé) ;
// `ongletId` à un onglet (épisode, session…) ou, avec SANS_ONGLET, aux rôles rangés nulle part.
export async function getCastingRoles(projetId: string, categorie: string | null = null, ongletId: string | null = null): Promise<CastingRole[]> {
  const supabase = createAdminClient();
  let query = supabase
    .from("casting_roles")
    .select(
      "id, projet_id, nom, date_tournage, date_tournage_fin, date_limite_envoi, categorie_cachet, ordre, mode, nb_videos, photo_labels, demande_bande_demo, message_corps, visible_partage, pdf_storage_path, pdf_filename, created_at, public_token, lien_public_actif, questions, onglet_id, ouvert_agents, agents_description, agents_age, agents_sequence, agents_repliques"
    )
    .eq("projet_id", projetId);
  if (categorie) query = query.eq("categorie_cachet", categorie);
  if (ongletId === SANS_ONGLET) query = query.is("onglet_id", null);
  else if (ongletId) query = query.eq("onglet_id", ongletId);
  const { data } = await query
    .order("ordre", { ascending: true })
    .order("created_at", { ascending: true })
    .order("id", { ascending: true })
    .returns<CastingRole[]>();

  return data ?? [];
}

/** Nom à afficher pour l'onglet demandé (titre des documents), ou null si tout le casting. */
export async function nomDeLOnglet(projetId: string, ongletId: string | null): Promise<string | null> {
  if (!ongletId) return null;
  if (ongletId === SANS_ONGLET) return "Sans onglet";
  return (await getCastingOnglets(projetId)).find((o) => o.id === ongletId)?.nom ?? null;
}

export async function getCastingOnglets(projetId: string): Promise<CastingOnglet[]> {
  const supabase = createAdminClient();
  const { data } = await supabase
    .from("casting_onglets")
    .select("id, projet_id, nom, ordre")
    .eq("projet_id", projetId)
    .order("ordre", { ascending: true })
    .order("created_at", { ascending: true })
    .returns<CastingOnglet[]>();
  return data ?? [];
}

export async function getCastingEntries(projetId: string): Promise<CastingEntry[]> {
  const supabase = createAdminClient();
  const { data } = await supabase
    .from("casting_entries")
    .select(
      "id, projet_id, role_id, figurant_id, booking_id, candidature_id, request_token, video_storage_paths, video_labels, requested_at, submitted_at, date_limite_perso, rappel_selftape_le, rappels_selftape, statut, mode, notes, visible_partage, reponses, photo_vignette_id, medias_masques, photos_exclues_docs, ordre_photos, figurants(prenom, nom, email, telephone, adresse, code_postal, ville, langues, genre, date_naissance, a_vehicule, vehicule_voiture, vehicule_velo, vehicule_moto, vehicule_scooter, compte_myrole, est_comedien, agent_nom, agent_email, agent_telephone, agent_agence, taille_cm, poids_kg, pointure, veste, pantalon, figurant_liens(label, url))"
    )
    .eq("projet_id", projetId)
    .order("requested_at", { ascending: false })
    .returns<CastingEntry[]>();

  // Couple : nom du ou de la partenaire avec qui la personne a postulé sur ce projet.
  const couples = data && data.length > 0 ? await partenairesDuProjet(projetId) : null;
  const entries = (data ?? []).map((e) => {
    const p = couples ? partenaireDeLEntree(couples, e) : null;
    return { ...e, partenaire: p?.nom ?? null, partenaire_id: p?.id ?? null, partenaire_fiche: p ? { prenom: p.prenom, nom: p.nomFamille, ville: p.ville } : null };
  });

  // Règle du site : ordre alphabétique (nom, puis prénom).
  return trierParNom(entries, (e) => e.figurants);
}

// Signe toutes les vidéos de tous les profils passés en une seule requête
// Storage, au lieu d'un appel createSignedUrl par vidéo par profil — voir
// getPhotosByFigurantId pour le même principe côté photos.
export async function getCastingVideoUrlPairsByEntries(
  entries: { id: string; video_storage_paths: string[]; video_labels?: string[] }[]
): Promise<Map<string, { path: string; url: string; label: string }[]>> {
  const map = new Map<string, { path: string; url: string; label: string }[]>();
  const allPaths = Array.from(new Set(entries.flatMap((e) => e.video_storage_paths))).sort();
  if (allPaths.length === 0) return map;

  const signedUrls = await getCachedSignedUrls("casting-videos", allPaths);
  const urlByPath = new Map(signedUrls.map((s) => [s.path, s.signedUrl ?? null]));

  for (const entry of entries) {
    const pairs = entry.video_storage_paths
      .map((path, i) => {
        const url = urlByPath.get(path);
        return url ? { path, url, label: entry.video_labels?.[i] || `Vidéo ${i + 1}` } : null;
      })
      .filter((p): p is { path: string; url: string; label: string } => !!p);
    if (pairs.length > 0) map.set(entry.id, pairs);
  }
  return map;
}

export type CastingEntryPhoto = { id: string; label: string; url: string };

// Les photos envoyées pour un casting (pas juste le portrait) — retrouvées
// via casting_entry_id, posé sur figurant_photos à la soumission.
export async function getCastingEntryPhotos(
  entryIds: string[]
): Promise<Map<string, CastingEntryPhoto[]>> {
  const map = new Map<string, CastingEntryPhoto[]>();
  if (entryIds.length === 0) return map;

  const supabase = createAdminClient();
  const { data } = await supabase
    .from("figurant_photos")
    .select("id, casting_entry_id, label, storage_path")
    .in("casting_entry_id", entryIds)
    .returns<{ id: string; casting_entry_id: string | null; label: string | null; storage_path: string }[]>();

  const photos = (data ?? []).filter((p) => p.casting_entry_id);

  // Une seule requête pour signer tous les chemins d'un coup, comme
  // getPhotosByFigurantId — un aller-retour Storage par photo ici faisait
  // ramper les rôles à beaucoup de profils. Passée par le cache partagé
  // (signed-urls.ts) pour réutiliser la même URL d'une vue à l'autre.
  const paths = photos.map((p) => p.storage_path).sort();
  const signedUrls = await getCachedSignedUrls("figurant-photos", paths);
  const urlByPath = new Map(signedUrls.map((s) => [s.path, s.signedUrl ?? null]));

  for (const photo of photos) {
    const url = urlByPath.get(photo.storage_path);
    if (!url) continue;
    const list = map.get(photo.casting_entry_id!) ?? [];
    list.push({ id: photo.id, label: photo.label ?? "Photo", url });
    map.set(photo.casting_entry_id!, list);
  }

  return map;
}
