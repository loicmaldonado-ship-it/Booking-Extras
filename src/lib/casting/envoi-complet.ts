// Envoi de selftape : tout ce que le rôle demande est obligatoire (14/12/2026, Loïc : « l'envoi ne peut pas se faire
// s'ils n'ont pas tout mis »). Avant, seule la première vidéo l'était : un rôle à trois vidéos partait avec une seule,
// et le lien se fermait derrière. Le lien de bande démo reste facultatif (il est annoncé comme tel).
//
// Même règle sur la page (pour dire tout de suite ce qui manque) et à l'enregistrement (qui ne fait pas confiance
// à la page).

/** Numéros (1, 2, 3…) des vidéos demandées qui ne sont pas encore arrivées. */
export function videosManquantes(nbVideos: number, arrivees: boolean[]): number[] {
  const manquantes: number[] = [];
  for (let i = 0; i < Math.max(0, nbVideos); i++) if (!arrivees[i]) manquantes.push(i + 1);
  return manquantes;
}

/** Photos demandées par le rôle et pas encore choisies, dans l'ordre du rôle. */
export function photosManquantes(labels: string[], fournies: string[]): string[] {
  return labels.filter((label) => !fournies.includes(label));
}

/** Phrase affichée à la personne, ou null si rien ne manque. */
export function messageEnvoiIncomplet(videos: number[], photos: string[]): string | null {
  const manques = [...videos.map((n) => `la vidéo ${n}`), ...photos.map((label) => `la photo « ${label} »`)];
  if (manques.length === 0) return null;
  const liste = manques.length === 1 ? manques[0] : `${manques.slice(0, -1).join(", ")} et ${manques[manques.length - 1]}`;
  return `Il manque ${liste}. Tout ce qui est demandé est obligatoire pour envoyer.`;
}

/**
 * Créneaux (0, 1, 2…) des vidéos reçues, lus dans leurs chemins de dépôt (« …-video-<créneau>-<identifiant>.mp4 »).
 * Sert à l'enregistrement pour nommer les vidéos manquantes plutôt que de seulement les compter.
 */
export function creneauxVideoRecus(paths: string[]): number[] {
  const creneaux: number[] = [];
  for (const path of paths) {
    const m = /-video-([0-9]+)-[0-9a-f-]{36}\.mp4$/i.exec(typeof path === "string" ? path : "");
    if (m) creneaux.push(Number(m[1]));
  }
  return creneaux;
}
