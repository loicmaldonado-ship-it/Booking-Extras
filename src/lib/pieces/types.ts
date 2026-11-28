// Pièce jointe (PDF ou photo) d'un modèle de message ou de la convocation d'une journée.
export type PieceJointe = {
  id: string;
  nom: string;
  mime: "application/pdf" | "image/jpeg" | "image/png" | "image/webp";
  taille: number;
  token: string;
  expire_le: string;
};

export const PIECES_MAX = 5;
// Une pièce disparaît 21 jours après son dernier envoi.
export const PIECES_DUREE_JOURS = 21;
// Au-delà, les fichiers ne partent plus en pièces jointes (Gmail refuse ~25 Mo) mais en liens.
export const PIECES_EMAIL_MAX_OCTETS = 18 * 1024 * 1024;
export const PIECE_PDF_MAX_OCTETS = 15 * 1024 * 1024;

export function lienPiece(origin: string, token: string) {
  return `${origin.replace(/\/+$/, "")}/piece/${token}`;
}

// Bloc de liens à la fin d'un message (textos, espace de la personne) : ces canaux ne portent pas de fichier.
export function texteAvecLiens(corps: string, pieces: Pick<PieceJointe, "nom" | "token">[], origin: string) {
  if (pieces.length === 0) return corps;
  const lignes = pieces.map((p) => `• ${p.nom} : ${lienPiece(origin, p.token)}`);
  return `${corps.trimEnd()}\n\nPièces jointes :\n${lignes.join("\n")}`;
}

export function tailleLisible(octets: number) {
  return octets >= 1024 * 1024 ? `${(octets / (1024 * 1024)).toFixed(1).replace(".", ",")} Mo` : `${Math.max(1, Math.round(octets / 1024))} Ko`;
}
