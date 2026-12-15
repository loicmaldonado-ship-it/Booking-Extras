import { pickPortrait, type FigurantPhotoWithUrl } from "@/lib/documents/data";

export type PhotoVignette = { id: string; url: string; label: string };

const LIBELLES: Record<string, string> = {
  portrait: "Portrait",
  pied: "En pied",
  selfie: "Selfie",
  autre: "Photo",
  tenue: "Essayage",
};

// Photos envoyées par un agent pour CE rôle : recopiées de sa proposition sous « <fiche>/casting-<identifiant>.<ext> ».
// Les photos d'une selftape portent en plus la ligne du rôle et la vue (« casting-<ligne>-<vue>-… »), celles ajoutées
// par l'équipe commencent par « staff-casting- » : aucune des deux n'est prise ici.
const CHEMIN_PHOTO_AGENT = /\/casting-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[a-z0-9]+$/i;

type PhotoDeRole = Pick<FigurantPhotoWithUrl, "id" | "type" | "url" | "storage_path" | "created_at" | "casting_entry_id">;

const parDateDEnvoi = (a: { created_at?: string; id: string }, b: { created_at?: string; id: string }) =>
  (a.created_at ?? "").localeCompare(b.created_at ?? "") || a.id.localeCompare(b.id);

// Les photos de l'agent pour ce rôle, dans l'ordre où il les a envoyées (la première d'abord).
export function photosAgent<T extends PhotoDeRole>(entry: { id: string }, photos: T[] | undefined): T[] {
  return (photos ?? [])
    .filter((p) => p.type === "casting" && !!p.url && p.casting_entry_id === entry.id && CHEMIN_PHOTO_AGENT.test(p.storage_path ?? ""))
    .sort(parDateDEnvoi);
}

// Photos proposables pour la vignette d'un profil dans un rôle : celles du
// profil (+ essayages de ce projet) et celles envoyées pour CE rôle, dans l'ordre d'envoi.
export function photosPourVignette(
  entry: { id: string },
  photos: FigurantPhotoWithUrl[] | undefined,
  projetId: string
): PhotoVignette[] {
  const envoyees: PhotoVignette[] = [];
  const profil: PhotoVignette[] = [];
  for (const p of [...(photos ?? [])].sort(parDateDEnvoi)) {
    if (!p.url) continue;
    if (p.type === "casting") {
      if (p.casting_entry_id === entry.id) envoyees.push({ id: p.id, url: p.url, label: p.label ?? "Photo" });
    } else if (p.type in LIBELLES && (p.type !== "tenue" || p.projet_id === projetId)) {
      profil.push({ id: p.id, url: p.url, label: LIBELLES[p.type] });
    }
  }
  return [...envoyees, ...profil];
}

// Photo principale d'un profil dans un rôle. Dans l'ordre : celle choisie par l'équipe si elle existe encore ;
// l'essayage du projet ; la première photo envoyée par l'agent pour ce rôle (demande de Loïc, 15/12/2026 : plus
// récente que le portrait de la fiche) ; le portrait de la fiche. `saufAgent` écarte des photos d'agent (celles
// retirées du lien réal, par exemple) : la suivante est prise à la place.
export function vignetteCasting(
  entry: { id: string; photo_vignette_id: string | null },
  photos: FigurantPhotoWithUrl[] | undefined,
  projetId: string,
  saufAgent?: (photoId: string) => boolean
): string | null {
  const choisie = entry.photo_vignette_id ? photos?.find((p) => p.id === entry.photo_vignette_id)?.url : null;
  if (choisie) return choisie;
  const fiche = pickPortrait(photos, projetId);
  if (fiche?.type === "tenue" && fiche.url) return fiche.url;
  const agent = photosAgent(entry, photos).find((p) => !saufAgent?.(p.id));
  return agent?.url ?? fiche?.url ?? null;
}

// Photo de la carte d'un profil dans un rôle, au Casting ET au Présentiel (toujours la même, 10/12/2026) : la vignette
// (choisie à la main, sinon essayage du projet, sinon première photo de l'agent, sinon portrait) ; à défaut, une
// autre photo envoyée pour CE rôle (selftape, photo ajoutée par l'équipe).
export function photoCarteCasting(
  entry: { id: string; photo_vignette_id: string | null },
  photos: FigurantPhotoWithUrl[] | undefined,
  projetId: string
): string | null {
  return (
    vignetteCasting(entry, photos, projetId) ??
    photos?.find((p) => p.type === "casting" && p.url && p.casting_entry_id === entry.id)?.url ??
    null
  );
}
