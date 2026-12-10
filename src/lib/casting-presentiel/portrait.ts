import { pickPortrait, type FigurantPhotoWithUrl } from "@/lib/documents/data";
import { photoCarteCasting } from "@/lib/casting/vignette";

// Photo d'une personne dans le Présentiel : la même que sur sa carte du Casting quand on connaît sa carte (même
// personne, même rôle : vignette choisie à la main comprise). Sinon celle de sa fiche (portrait, ou tenue du projet) ;
// à défaut, une photo envoyée pour son casting dans CE projet (profil venu d'un agent, sans photo sur sa fiche).
// Jamais la photo de casting d'un autre projet.
export function portraitPresentiel(
  photos: FigurantPhotoWithUrl[] | undefined,
  projetId: string,
  entreesDuProjet: Set<string>,
  carteCasting?: { id: string; photo_vignette_id: string | null } | null
): string | null {
  const carte = carteCasting ? photoCarteCasting(carteCasting, photos, projetId) : null;
  if (carte) return carte;
  const fiche = pickPortrait(photos, projetId)?.url;
  if (fiche) return fiche;
  return photos?.find((p) => p.type === "casting" && p.url && p.casting_entry_id && entreesDuProjet.has(p.casting_entry_id))?.url ?? null;
}
