// Le lien de selftape refuse un fichier qui n'est pas une vraie vidéo (16/12/2026) : un candidat avait envoyé, sous un
// nom en .mp4, un raccourci Internet vers YouTube (74 octets) puis une page web enregistrée ; le site les avait
// acceptés et ses vidéos « ne se lançaient pas ». On lit les premiers octets du fichier, pas son nom.

// Moins que ça, ce n'est pas une vidéo, quel que soit son format.
export const TAILLE_MIN_VIDEO = 20 * 1024;

export type VerdictVideo = { ok: true } | { ok: false; message: string };

function texte(octets: Uint8Array, debut: number, fin: number): string {
  return String.fromCharCode(...octets.subarray(debut, fin));
}

export function verdictVideo(octets: Uint8Array, taille: number): VerdictVideo {
  const entete = texte(octets, 0, Math.min(octets.length, 512)).trimStart().toLowerCase();
  if (entete.startsWith("[internetshortcut]") || entete.includes("youtu")) {
    return {
      ok: false,
      message:
        "Ce fichier est un raccourci vers une vidéo en ligne (YouTube…), pas la vidéo elle-même : choisis le fichier vidéo enregistré sur ton téléphone ou ton ordinateur.",
    };
  }
  if (entete.startsWith("<!doctype") || entete.startsWith("<html") || entete.startsWith("<?xml")) {
    return {
      ok: false,
      message: "Ce fichier est une page web enregistrée, pas une vidéo : choisis le fichier vidéo lui-même.",
    };
  }
  // MP4 / MOV / 3GP / M4V : « ftyp » à l'octet 4. WebM / MKV : 1A 45 DF A3. AVI : RIFF….AVI. MPEG : 00 00 01 BA/B3.
  const ftyp = texte(octets, 4, 8) === "ftyp" || texte(octets, 4, 8) === "moov" || texte(octets, 4, 8) === "mdat" || texte(octets, 4, 8) === "wide" || texte(octets, 4, 8) === "free";
  const webm = octets[0] === 0x1a && octets[1] === 0x45 && octets[2] === 0xdf && octets[3] === 0xa3;
  const avi = texte(octets, 0, 4) === "RIFF" && texte(octets, 8, 11) === "AVI";
  const mpeg = octets[0] === 0 && octets[1] === 0 && octets[2] === 1 && (octets[3] === 0xba || octets[3] === 0xb3);
  if (!ftyp && !webm && !avi && !mpeg) {
    return { ok: false, message: "Ce fichier n'est pas une vidéo lisible : choisis le fichier vidéo lui-même (MP4, MOV…)." };
  }
  if (taille < TAILLE_MIN_VIDEO) {
    return { ok: false, message: "Ce fichier vidéo est vide ou abîmé : choisis à nouveau la vidéo." };
  }
  return { ok: true };
}

export async function verifierVraieVideo(file: Blob): Promise<VerdictVideo> {
  const octets = new Uint8Array(await file.slice(0, 512).arrayBuffer());
  return verdictVideo(octets, file.size);
}
