import { createBrowserSupabaseClient } from "@/lib/supabase/browser";
import { preparerPieceEquipe } from "@/lib/equipe-fil/actions";
import { PIECE_MAX_OCTETS, TYPES_PIECE, typeSimple, type GenrePiece } from "@/lib/equipe-fil/activite";

// Vocal ou image du chat d'équipe, côté navigateur : le serveur prépare une adresse d'envoi signée pour ce fil, puis
// le fichier part directement dans l'espace de stockage (il ne traverse pas le serveur du site).

export type PieceAEnvoyer = { fichier: Blob; genre: GenrePiece; duree?: number };

// Format d'enregistrement : MP4 (AAC) d'abord, lisible partout — Safari sur iPhone ne lit pas toujours le WebM ; à
// défaut, ce que le navigateur sait enregistrer. null : pas d'enregistrement possible ici.
export function typeVocal(): string | null {
  if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) return null;
  for (const type of ["audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"]) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return null;
}

// Refus avant tout envoi, dit dans les mots de la personne. null : le fichier est acceptable.
export function refusPiece(fichier: Blob): string | null {
  if (!TYPES_PIECE[typeSimple(fichier.type)]) return "Ce type de fichier n'est pas accepté (GIF, PNG, JPEG ou WebP).";
  if (fichier.size > PIECE_MAX_OCTETS) return "Ce fichier dépasse 10 Mo : choisis-en un plus léger.";
  if (fichier.size === 0) return "Ce fichier est vide.";
  return null;
}

export async function deposerPiece(cle: string, piece: PieceAEnvoyer): Promise<{ error: string } | { chemin: string; genre: GenrePiece }> {
  const type = typeSimple(piece.fichier.type);
  const refus = refusPiece(piece.fichier);
  if (refus) return { error: refus };
  const cible = await preparerPieceEquipe(cle, type);
  if (cible.error || !cible.bucket || !cible.path || !cible.token || !cible.genre) {
    return { error: cible.error ?? "Impossible de préparer l'envoi. Réessaie." };
  }
  const { error } = await createBrowserSupabaseClient()
    .storage.from(cible.bucket)
    .uploadToSignedUrl(cible.path, cible.token, piece.fichier, { contentType: type });
  if (error) return { error: "Le fichier n'est pas parti (connexion coupée ?). Réessaie." };
  return { chemin: cible.path, genre: cible.genre };
}
