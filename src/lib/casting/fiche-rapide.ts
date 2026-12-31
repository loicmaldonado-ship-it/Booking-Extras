"use server";

// Fiche rapide d'un profil, ouverte depuis la vue globale du Casting (16/12/2026, demande de Loïc : « quand on clique
// sur un profil, une fenêtre qui résume son état, ses vidéos, ce qu'on va mettre dans le lien réal, et de quoi le
// relancer »). Chargée seulement au clic : les liens des vidéos ne sont signés que pour la personne ouverte.
import { createAdminClient } from "@/lib/supabase/admin";
import { checkProjetAccess, getCurrentProfile } from "@/lib/auth/session";
import { isOwner } from "@/lib/auth/owner";
import { comedienPoolIdFor } from "@/lib/figurants/comedien-privacy";
import { getCastingEntryPhotos, getCastingVideoUrlPairsByEntries } from "./data";
import { getPhotosByFigurantId } from "@/lib/documents/data";
import { clePhotoReel, cleVideoReel, photosDuProfil, vignetteReel } from "./reel-affichage";
import { ordonnerPhotos } from "./ordre-photos";
import { vignetteCasting } from "./vignette";
import { dateLimiteEffective } from "./date-limite";
import { attendSelftape } from "./vue-globale";
import { noterSelftapeVue } from "./selftapes-vues";
import { nomComplet } from "@/lib/noms";
import type { BookingStatut } from "@/lib/bookings/types";

// `path` : chemin de la vidéo dans le stockage (pour la renommer) ; absent pour les photos.
// `photoId` : id de la photo (pour changer son ordre) ; absent pour les vidéos.
// `duRole` : photo envoyée pour ce rôle (sur la carte), la seule qu'on peut envoyer vers une autre carte (pas celles du profil).
export type MediaFiche = { cle: string; type: "photo" | "video"; url: string; label: string; surLienReel: boolean; path?: string; photoId?: string; duRole?: boolean };

export type FicheRapide = {
  entryId: string;
  figurantId: string;
  nom: string;
  // `photoLabels` : les photos que le rôle demande (« Portrait », « En pied »…), pour proposer les cases encore vides.
  role: { id: string; nom: string; dateLimite: string | null; visibleReel: boolean; photoLabels: string[] };
  statut: BookingStatut;
  mode: "selftape" | "presentiel";
  recueLe: string | null;
  rappelLe: string | null;
  rappels: number;
  ouvertJusquau: string | null;
  notes: string;
  visibleReel: boolean;
  portrait: string | null;
  // Id de la photo qui sert de vignette au profil sur le lien réal (même calcul que le lien), pour la repérer.
  vignetteReelId: string | null;
  medias: MediaFiche[];
  joignable: boolean;
  viaAgent: boolean;
  peutRelancer: boolean;
};

type Ligne = {
  id: string;
  projet_id: string;
  role_id: string;
  figurant_id: string;
  statut: BookingStatut;
  mode: string | null;
  submitted_at: string | null;
  date_limite_perso: string | null;
  rappel_selftape_le: string | null;
  rappels_selftape: number | null;
  notes: string | null;
  visible_partage: boolean | null;
  photo_vignette_id: string | null;
  medias_masques: string[] | null;
  ordre_photos: string[] | null;
  video_storage_paths: string[] | null;
  video_labels: string[] | null;
  figurants: {
    prenom: string | null;
    nom: string | null;
    email: string | null;
    agent_email: string | null;
    est_comedien: boolean | null;
    comedien_pool_id: string | null;
  } | null;
  casting_roles: { nom: string; date_limite_envoi: string | null; visible_partage: boolean | null; photo_labels: string[] | null } | null;
};

export async function chargerFicheRapide(entryId: string): Promise<{ error?: string; fiche?: FicheRapide }> {
  if (typeof entryId !== "string" || !/^[0-9a-f-]{36}$/i.test(entryId)) return { error: "Profil introuvable." };
  const supabase = createAdminClient();
  const { data: e } = await supabase
    .from("casting_entries")
    .select(
      "id, projet_id, role_id, figurant_id, statut, mode, submitted_at, date_limite_perso, rappel_selftape_le, rappels_selftape, notes, visible_partage, photo_vignette_id, medias_masques, ordre_photos, video_storage_paths, video_labels, figurants(prenom, nom, email, agent_email, est_comedien, comedien_pool_id), casting_roles(nom, date_limite_envoi, visible_partage, photo_labels)"
    )
    .eq("id", entryId)
    .maybeSingle<Ligne>();
  if (!e) return { error: "Profil introuvable." };
  const refus = await checkProjetAccess(e.projet_id);
  if (refus) return { error: refus };

  const [videos, photosRole, photosFiche] = await Promise.all([
    getCastingVideoUrlPairsByEntries([{ id: e.id, video_storage_paths: e.video_storage_paths ?? [], video_labels: e.video_labels ?? [] }]),
    getCastingEntryPhotos([e.id]),
    getPhotosByFigurantId([e.figurant_id]),
  ]);
  const masques = new Set(e.medias_masques ?? []);
  // Comme l'aperçu du lien réal : les vidéos, puis les photos envoyées pour le rôle, puis celles du profil.
  const pourLeRole = photosRole.get(e.id) ?? [];
  const dejaVues = new Set(pourLeRole.map((p) => p.url));
  const idsDuRole = new Set(pourLeRole.map((p) => p.id));
  const photos = ordonnerPhotos(
    [...pourLeRole, ...photosDuProfil(photosFiche.get(e.figurant_id), e.projet_id, "fr").filter((p) => !dejaVues.has(p.url))],
    e.ordre_photos
  );

  // La vignette du profil sur le lien réal (src/app/partage/casting/[token]/page.tsx : vignetteReel).
  const urlVignetteReel = vignetteReel(e, photosFiche.get(e.figurant_id), e.projet_id);
  const idVignetteReel = urlVignetteReel ? (photosFiche.get(e.figurant_id)?.find((p) => p.url === urlVignetteReel)?.id ?? null) : null;

  const profile = await getCurrentProfile();
  // La fenêtre montre ses vidéos : cette selftape est regardée, pour la personne connectée seulement.
  if (profile && e.submitted_at) await noterSelftapeVue(profile.id, e.id, e.submitted_at);
  const horsEquipe = !isOwner(profile) && !!e.figurants?.est_comedien && e.figurants.comedien_pool_id !== comedienPoolIdFor(profile);
  const joignable = !!(e.figurants?.email || e.figurants?.agent_email);

  return {
    fiche: {
      entryId: e.id,
      figurantId: e.figurant_id,
      nom: nomComplet(e.figurants) || "—",
      role: {
        id: e.role_id,
        nom: e.casting_roles?.nom ?? "",
        dateLimite: e.casting_roles?.date_limite_envoi ?? null,
        visibleReel: e.casting_roles?.visible_partage !== false,
        photoLabels: e.casting_roles?.photo_labels ?? [],
      },
      statut: e.statut,
      mode: e.mode === "presentiel" ? "presentiel" : "selftape",
      recueLe: e.submitted_at,
      rappelLe: e.rappel_selftape_le,
      rappels: e.rappels_selftape ?? 0,
      ouvertJusquau: dateLimiteEffective(e.casting_roles?.date_limite_envoi, e.date_limite_perso),
      notes: e.notes ?? "",
      visibleReel: !!e.visible_partage,
      portrait: vignetteCasting(e, photosFiche.get(e.figurant_id), e.projet_id),
      vignetteReelId: idVignetteReel,
      medias: [
        ...(videos.get(e.id) ?? []).map((v) => ({
          cle: cleVideoReel(v.path),
          type: "video" as const,
          path: v.path,
          url: v.url,
          label: v.label,
          surLienReel: !masques.has(cleVideoReel(v.path)),
        })),
        ...photos.map((p) => ({
          cle: clePhotoReel(p.id),
          type: "photo" as const,
          photoId: p.id,
          duRole: idsDuRole.has(p.id),
          url: p.url,
          label: p.label,
          surLienReel: !masques.has(clePhotoReel(p.id)),
        })),
      ],
      joignable,
      viaAgent: !e.figurants?.email && !!e.figurants?.agent_email,
      peutRelancer: attendSelftape(e) && !horsEquipe && joignable,
    },
  };
}
