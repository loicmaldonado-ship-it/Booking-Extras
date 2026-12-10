"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkProjetAccess, getCurrentProfile } from "@/lib/auth/session";
import { BUCKET_BAC, prefixeBac, cheminBacValide } from "@/lib/casting-presentiel/videos-bac-chemins";

// Bac des vidéos d'une journée de casting présentiel (10/12/2026) : dépôt en vrac depuis l'iPhone, rangement ensuite
// dans la carte du bon profil (même place que les selftapes : casting_entries.video_storage_paths).

// Une vidéo rangée rejoint celles du profil (selftapes), dans « casting-videos ».
const BUCKET_CASTING = "casting-videos";

async function journee(journeeId: string) {
  const { data } = await createAdminClient()
    .from("casting_presentiel_journees")
    .select("id, projet_id")
    .eq("id", journeeId)
    .maybeSingle();
  return data as { id: string; projet_id: string } | null;
}

function revalider() {
  revalidatePath("/casting");
  revalidatePath("/casting/presentiel/journee");
}

// Prépare l'envoi direct navigateur → stockage d'une vidéo du bac (un fichier lourd ne passe pas par le serveur).
export async function creerEnvoiBac(journeeId: string): Promise<{ bucket?: string; path?: string; token?: string; error?: string }> {
  const j = await journee(journeeId);
  if (!j) return { error: "Journée introuvable." };
  const accessError = await checkProjetAccess(j.projet_id);
  if (accessError) return { error: accessError };
  const path = `${prefixeBac(journeeId)}${crypto.randomUUID()}.mp4`;
  const { data, error } = await createAdminClient().storage.from(BUCKET_BAC).createSignedUploadUrl(path);
  if (error || !data) return { error: "Impossible de préparer l'envoi. Réessaie." };
  return { bucket: BUCKET_BAC, path: data.path, token: data.token };
}

// Note la vidéo dans le bac une fois le fichier arrivé dans le stockage.
export async function ajouterAuBac(params: {
  journeeId: string;
  path: string;
  nomFichier: string;
  filmeeLe: string | null;
  octets: number;
}): Promise<{ error?: string }> {
  const j = await journee(params.journeeId);
  if (!j) return { error: "Journée introuvable." };
  const accessError = await checkProjetAccess(j.projet_id);
  if (accessError) return { error: accessError };
  if (!cheminBacValide(params.path, params.journeeId)) return { error: "Chemin vidéo non autorisé." };
  const supabase = createAdminClient();
  const { error: storageError } = await supabase.storage.from(BUCKET_BAC).info(params.path);
  if (storageError) return { error: "La vidéo n'a pas été retrouvée dans le stockage." };
  const filmee = params.filmeeLe && !Number.isNaN(Date.parse(params.filmeeLe)) ? new Date(params.filmeeLe).toISOString() : null;
  const { error } = await supabase.from("casting_presentiel_videos_bac").upsert(
    {
      projet_id: j.projet_id,
      journee_id: j.id,
      storage_path: params.path,
      nom_fichier: params.nomFichier.slice(0, 200),
      filmee_le: filmee,
      octets: Number.isFinite(params.octets) ? Math.round(params.octets) : null,
      ajoute_par: (await getCurrentProfile())?.id ?? null,
    },
    { onConflict: "storage_path" }
  );
  if (error) return { error: "Vidéo envoyée, mais pas notée dans le bac. Réessaie." };
  revalider();
  return {};
}

// Range une vidéo du bac dans la carte d'un profil (entrée de casting du même projet) : le fichier est déplacé dans le
// dossier du profil, ajouté à ses vidéos, et quitte le bac.
export async function rangerVideoBac(videoId: string, castingEntryId: string): Promise<{ error?: string; path?: string }> {
  const supabase = createAdminClient();
  const [{ data: video }, { data: entry }] = await Promise.all([
    supabase.from("casting_presentiel_videos_bac").select("id, projet_id, journee_id, storage_path, filmee_le").eq("id", videoId).maybeSingle(),
    supabase
      .from("casting_entries")
      .select("id, projet_id, figurant_id, video_storage_paths, video_labels")
      .eq("id", castingEntryId)
      .maybeSingle(),
  ]);
  if (!video) return { error: "Cette vidéo n'est plus dans le bac (déjà rangée ?)." };
  if (!entry) return { error: "Profil introuvable dans le casting." };
  if (entry.projet_id !== video.projet_id) return { error: "Ce profil n'est pas dans ce projet." };
  const accessError = await checkProjetAccess(video.projet_id);
  if (accessError) return { error: accessError };

  // Même forme de chemin qu'une vidéo ajoutée par l'équipe depuis la carte.
  const destination = `${entry.figurant_id}/${entry.id}-video-${crypto.randomUUID()}.mp4`;
  const { error: moveError } = await supabase.storage
    .from(BUCKET_BAC)
    .move(video.storage_path, destination, { destinationBucket: BUCKET_CASTING });
  if (moveError) return { error: "Impossible de déplacer la vidéo. Réessaie." };

  const anciens: string[] = entry.video_storage_paths ?? [];
  const labels = anciens.map((_, i) => entry.video_labels?.[i] || `Vidéo ${i + 1}`);
  const heure = video.filmee_le
    ? new Date(video.filmee_le).toLocaleString("fr-FR", { timeZone: "Europe/Paris", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
    : null;
  labels.push(heure ? `Casting présentiel (${heure})` : "Casting présentiel");
  const { error: updateError } = await supabase
    .from("casting_entries")
    .update({ video_storage_paths: [...anciens, destination], video_labels: labels })
    .eq("id", entry.id);
  if (updateError) {
    // On remet le fichier dans le bac pour ne rien perdre.
    await supabase.storage.from(BUCKET_CASTING).move(destination, video.storage_path, { destinationBucket: BUCKET_BAC });
    return { error: "La vidéo n'a pas pu être ajoutée à la carte. Réessaie." };
  }
  await supabase.from("casting_presentiel_videos_bac").delete().eq("id", video.id);
  revalider();
  return { path: destination };
}

// Retire une vidéo du bac (mauvaise prise, doublon) : fichier et ligne supprimés.
export async function supprimerVideoBac(videoId: string): Promise<{ error?: string }> {
  const supabase = createAdminClient();
  const { data: video } = await supabase.from("casting_presentiel_videos_bac").select("id, projet_id, storage_path").eq("id", videoId).maybeSingle();
  if (!video) return {};
  const accessError = await checkProjetAccess(video.projet_id);
  if (accessError) return { error: accessError };
  const { error: storageError } = await supabase.storage.from(BUCKET_BAC).remove([video.storage_path]);
  if (storageError) return { error: "La vidéo n'a pas pu être supprimée du stockage." };
  await supabase.from("casting_presentiel_videos_bac").delete().eq("id", video.id);
  revalider();
  return {};
}
