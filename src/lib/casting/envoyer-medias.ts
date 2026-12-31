"use server";

// Envoyer des vidéos / photos d'une carte du Casting vers une autre carte (16/12/2026, demande de Loïc : « une
// personne qui passe plusieurs rôles a mis toutes ses vidéos sur un seul rôle ; il faudrait pouvoir envoyer ses
// vidéos ailleurs, vers un autre rôle ou un autre profil, même quand on se trompe »).
// Le fichier est copié dans le dossier de la personne visée (au nom de la carte visée), puis, pour « Déplacer »,
// retiré de la carte de départ (le fichier d'origine n'est effacé que si plus aucune carte ne s'en sert).
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkProjetAccess, getCurrentProfile } from "@/lib/auth/session";
import { noterSelftapeVue } from "./selftapes-vues";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { nomComplet, trierParNom } from "@/lib/noms";
import { supprimerFichierPhotoSiOrphelin } from "@/lib/figurants/photos-fichiers";
import { libellePourNomDeFichier } from "./photos-profil";
import { cheminCopieVideo, cheminCopiePhoto, libellesAlignes, statutApresReception } from "./envoyer-medias-regles";
import type { BookingStatut } from "@/lib/bookings/types";

export type CarteDestination = {
  entryId: string;
  roleNom: string;
  nom: string;
  memePersonne: boolean;
  selftapeRecue: boolean;
};

type Entree = {
  id: string;
  projet_id: string;
  role_id: string;
  figurant_id: string;
  statut: BookingStatut;
  submitted_at: string | null;
  video_storage_paths: string[] | null;
  video_labels: string[] | null;
  ordre_photos: string[] | null;
  photo_vignette_id: string | null;
};
const CHAMPS = "id, projet_id, role_id, figurant_id, statut, submitted_at, video_storage_paths, video_labels, ordre_photos, photo_vignette_id";

async function lireEntree(supabase: ReturnType<typeof createAdminClient>, id: string) {
  const { data } = await supabase.from("casting_entries").select(CHAMPS).eq("id", id).maybeSingle<Entree>();
  return data;
}

// Les cartes du même projet où envoyer : d'abord les autres rôles de la même personne, puis tout le monde.
export async function cartesPourEnvoi(entryId: string): Promise<{ error?: string; cartes?: CarteDestination[] }> {
  const supabase = createAdminClient();
  const source = await lireEntree(supabase, entryId);
  if (!source) return { error: "Carte introuvable." };
  const refus = await checkProjetAccess(source.projet_id);
  if (refus) return { error: refus };

  type Ligne = { id: string; role_id: string; figurant_id: string; submitted_at: string | null; figurants: { prenom: string | null; nom: string | null } | null };
  const [{ data: roles }, { data: entrees, error: lectureError }] = await Promise.all([
    supabase.from("casting_roles").select("id, nom").eq("projet_id", source.projet_id),
    // Tout le projet : au-delà de 1000 cartes, une lecture simple serait tronquée en silence.
    fetchAll<Ligne>((from, to) =>
      supabase
        .from("casting_entries")
        .select("id, role_id, figurant_id, submitted_at, figurants(prenom, nom)")
        .eq("projet_id", source.projet_id)
        .order("id")
        .range(from, to)
        .returns<Ligne[]>()
    ),
  ]);
  if (lectureError) return { error: "Lecture des cartes impossible, réessaie." };
  const nomsRoles = new Map((roles ?? []).map((r) => [r.id as string, r.nom as string]));
  const cartes = trierParNom(
    entrees.filter((e) => e.id !== entryId && nomsRoles.has(e.role_id)),
    (e) => e.figurants
  ).map((e) => ({
    entryId: e.id,
    roleNom: nomsRoles.get(e.role_id) ?? "",
    nom: nomComplet(e.figurants) || "—",
    memePersonne: e.figurant_id === source.figurant_id,
    selftapeRecue: !!e.submitted_at,
  }));
  return { cartes: [...cartes.filter((c) => c.memePersonne), ...cartes.filter((c) => !c.memePersonne)] };
}

export async function envoyerMediasCasting(args: {
  entryId: string;
  cibleEntryId: string;
  videos: string[];
  photos: string[];
  mode: "deplacer" | "copier";
  marquerRecue: boolean;
}): Promise<{ error?: string; videos?: number; photos?: number }> {
  const { entryId, cibleEntryId, mode } = args;
  const videos = [...new Set(args.videos ?? [])];
  const photos = [...new Set(args.photos ?? [])];
  if (videos.length + photos.length === 0) return { error: "Coche au moins une vidéo ou une photo." };
  if (mode !== "deplacer" && mode !== "copier") return { error: "Choix invalide." };
  if (entryId === cibleEntryId) return { error: "Choisis une autre carte que celle-ci." };

  const supabase = createAdminClient();
  const [source, cible] = await Promise.all([lireEntree(supabase, entryId), lireEntree(supabase, cibleEntryId)]);
  if (!source || !cible) return { error: "Carte introuvable : recharge la page." };
  const refus = await checkProjetAccess(source.projet_id);
  if (refus) return { error: refus };
  if (cible.projet_id !== source.projet_id) return { error: "On ne peut envoyer que vers une carte du même projet." };

  const cheminsSource = source.video_storage_paths ?? [];
  if (videos.some((p) => !cheminsSource.includes(p))) return { error: "Une vidéo n'est plus sur cette carte : recharge la page." };
  const { data: lignesPhotos, error: photosError } = photos.length
    ? await supabase.from("figurant_photos").select("id, storage_path, label").in("id", photos).eq("casting_entry_id", entryId)
    : { data: [] as { id: string; storage_path: string; label: string | null }[], error: null };
  if (photosError) return { error: "Lecture des photos impossible, réessaie." };
  if ((lignesPhotos ?? []).length !== photos.length) return { error: "Une photo n'est plus sur cette carte : recharge la page." };

  // 1. Copie des fichiers dans le dossier de la personne visée.
  const libellesSource = libellesAlignes(cheminsSource, source.video_labels);
  const videosCopiees: { chemin: string; libelle: string }[] = [];
  const photosCopiees: { chemin: string; libelle: string | null }[] = [];
  const annulerCopies = async () => {
    if (videosCopiees.length) await supabase.storage.from("casting-videos").remove(videosCopiees.map((v) => v.chemin));
    if (photosCopiees.length) await supabase.storage.from("figurant-photos").remove(photosCopiees.map((p) => p.chemin));
  };
  for (const p of videos) {
    const chemin = cheminCopieVideo(cible.figurant_id, cible.id, crypto.randomUUID());
    const { error } = await supabase.storage.from("casting-videos").copy(p, chemin);
    if (error) {
      await annulerCopies();
      return { error: "Une vidéo n'a pas pu être copiée ; rien n'a changé. Réessaie." };
    }
    videosCopiees.push({ chemin, libelle: libellesSource[cheminsSource.indexOf(p)] });
  }
  for (const ph of lignesPhotos ?? []) {
    const chemin = cheminCopiePhoto(cible.figurant_id, libellePourNomDeFichier(ph.label ?? "photo"), crypto.randomUUID(), ph.storage_path);
    const { error } = await supabase.storage.from("figurant-photos").copy(ph.storage_path, chemin);
    if (error) {
      await annulerCopies();
      return { error: "Une photo n'a pas pu être copiée ; rien n'a changé. Réessaie." };
    }
    photosCopiees.push({ chemin, libelle: ph.label });
  }

  // 2. Ajout sur la carte visée (vidéos à la suite, noms gardés ; selftape comptée reçue si demandé).
  const cheminsCible = cible.video_storage_paths ?? [];
  const majCible: Record<string, unknown> = {};
  if (videosCopiees.length) {
    majCible.video_storage_paths = [...cheminsCible, ...videosCopiees.map((v) => v.chemin)];
    majCible.video_labels = [...libellesAlignes(cheminsCible, cible.video_labels), ...videosCopiees.map((v) => v.libelle)];
  }
  if (args.marquerRecue && !cible.submitted_at) {
    majCible.submitted_at = new Date().toISOString();
    majCible.statut = statutApresReception(cible.statut);
  }
  if (Object.keys(majCible).length) {
    const { error } = await supabase.from("casting_entries").update(majCible).eq("id", cible.id);
    if (error) {
      await annulerCopies();
      return { error: "La carte visée n'a pas pu être mise à jour ; rien n'a changé. Réessaie." };
    }
    // Qui l'a rangée là l'a déjà vue : elle n'est « à regarder » que pour les autres.
    const moi = majCible.submitted_at ? await getCurrentProfile() : null;
    if (moi) await noterSelftapeVue(moi.id, cible.id, majCible.submitted_at as string);
  }
  if (photosCopiees.length) {
    const { error } = await supabase.from("figurant_photos").insert(
      photosCopiees.map((p) => ({
        figurant_id: cible.figurant_id,
        type: "casting",
        storage_path: p.chemin,
        projet_id: cible.projet_id,
        casting_entry_id: cible.id,
        label: p.libelle,
      }))
    );
    if (error) {
      await supabase.storage.from("figurant-photos").remove(photosCopiees.map((p) => p.chemin));
      revalidatePath("/casting");
      return { error: `Les photos n'ont pas pu être ajoutées${videosCopiees.length ? " (les vidéos, si)" : ""} ; elles restent sur la carte de départ.` };
    }
  }

  // 3. « Déplacer » : retirées de la carte de départ.
  if (mode === "deplacer") {
    if (videos.length) {
      const restants = cheminsSource.filter((p) => !videos.includes(p));
      const libellesRestants = cheminsSource.flatMap((p, i) => (videos.includes(p) ? [] : [libellesSource[i]]));
      const { error } = await supabase
        .from("casting_entries")
        .update({ video_storage_paths: restants, video_labels: libellesRestants })
        .eq("id", source.id);
      if (error) {
        revalidatePath("/casting");
        return { error: "Copiées sur l'autre carte, mais pas retirées d'ici : retire-les à la main." };
      }
      // Le fichier d'origine n'est effacé que si plus aucune carte ne s'en sert.
      for (const p of videos) {
        const { data: autres } = await supabase.from("casting_entries").select("id").contains("video_storage_paths", [p]).limit(1);
        if (autres && autres.length === 0) await supabase.storage.from("casting-videos").remove([p]);
      }
    }
    if (photos.length) {
      const { error } = await supabase.from("figurant_photos").delete().in("id", photos).eq("casting_entry_id", source.id);
      if (error) {
        revalidatePath("/casting");
        return { error: "Copiées sur l'autre carte, mais pas retirées d'ici : retire-les à la main." };
      }
      for (const ph of lignesPhotos ?? []) await supprimerFichierPhotoSiOrphelin(supabase, ph.storage_path);
      const maj: Record<string, unknown> = {};
      if ((source.ordre_photos ?? []).some((id) => photos.includes(id))) maj.ordre_photos = (source.ordre_photos ?? []).filter((id) => !photos.includes(id));
      if (source.photo_vignette_id && photos.includes(source.photo_vignette_id)) maj.photo_vignette_id = null;
      if (Object.keys(maj).length) await supabase.from("casting_entries").update(maj).eq("id", source.id);
    }
  }

  revalidatePath("/casting");
  return { videos: videosCopiees.length, photos: photosCopiees.length };
}
