// Règles pures de l'envoi de vidéos / photos d'une carte du Casting vers une autre (16/12/2026) : testables sans base.
import type { BookingStatut } from "@/lib/bookings/types";

// Même forme que les vidéos ajoutées par l'équipe (castingStaffVideoPathValid) : dossier de la personne, carte visée.
export function cheminCopieVideo(figurantId: string, entryId: string, uuid: string): string {
  return `${figurantId}/${entryId}-video-${uuid}.mp4`;
}

// Même forme que les photos ajoutées par l'équipe (addCastingPhoto), extension du fichier d'origine.
export function cheminCopiePhoto(figurantId: string, libelle: string, uuid: string, cheminOrigine: string): string {
  const ext = /\.([a-z0-9]{2,5})$/i.exec(cheminOrigine)?.[1]?.toLowerCase() ?? "jpg";
  return `${figurantId}/staff-casting-${libelle}-${uuid}.${ext}`;
}

// Un nom par vidéo, aligné sur les chemins (les vidéos jamais renommées prennent le nom qu'on leur voit).
export function libellesAlignes(chemins: string[], libelles: string[] | null | undefined): string[] {
  return chemins.map((_, i) => libelles?.[i] || `Vidéo ${i + 1}`);
}

// Selftape comptée reçue : comme un envoi terminé par la personne, « proposé » (affiché « Incomplet ») passe à « envoyé »
// (affiché « À traiter »), le reste ne bouge pas.
export function statutApresReception(statut: BookingStatut): BookingStatut {
  return statut === "proposé" ? "envoyé" : statut;
}
