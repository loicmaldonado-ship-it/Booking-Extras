// BUG-15: A public upload token only authorizes files for its specific entry.
// Never accept a client-supplied Storage path without checking its structure.
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";

export function castingVideoPathValid(path: unknown, figurantId: string, entryId: string, nbVideos: number): boolean {
  if (typeof path !== "string") return false;
  const prefix = `${figurantId}/${entryId}-video-`;
  if (!path.startsWith(prefix)) return false;
  const match = new RegExp(`^([0-9]+)-(${UUID})\\.mp4$`, "i").exec(path.slice(prefix.length));
  return !!match && Number.isSafeInteger(Number(match[1])) && Number(match[1]) < nbVideos;
}

export function castingPhotoPathValid(path: unknown, figurantId: string, entryId: string, label: string): boolean {
  if (typeof path !== "string") return false;
  const prefix = `${figurantId}/casting-${entryId}-${encodeURIComponent(label)}-`;
  if (!path.startsWith(prefix)) return false;
  return new RegExp(`^${UUID}\\.jpg$`, "i").test(path.slice(prefix.length));
}

// Dépôt fermé : seulement quand la personne a déjà transmis son envoi (l'équipe peut le rouvrir). Le statut ne ferme
// plus rien (13/12/2026, Loïc : « il faut que la personne puisse envoyer tant que le délai n'est pas fermé, pas lié
// au statut » — deux comédiens en CONFIRMÉ étaient bloqués). La date limite du rôle est vérifiée à part.
export function isCastingSubmissionLocked(entry: { submitted_at: string | null }): boolean {
  return !!entry.submitted_at;
}

/** Staff slots have no public slot number, and remain bound to one entry. */
export function castingStaffVideoPathValid(path: unknown, figurantId: string, entryId: string): boolean {
  if (typeof path !== "string") return false;
  const prefix = `${figurantId}/${entryId}-video-`;
  return path.startsWith(prefix) && new RegExp(`^${UUID}\\.mp4$`, "i").test(path.slice(prefix.length));
}
