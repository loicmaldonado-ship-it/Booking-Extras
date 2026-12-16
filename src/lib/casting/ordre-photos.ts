// Photos dans l'ordre choisi par l'équipe (casting_entries.ordre_photos, 16/12/2026) : celles de la liste d'abord, dans
// cet ordre ; les autres (ajoutées après) ensuite, dans l'ordre habituel.
export function ordonnerPhotos<T extends { id: string }>(photos: T[], ordre: string[] | null | undefined): T[] {
  if (!ordre || ordre.length === 0) return photos;
  const rang = new Map(ordre.map((id, i) => [id, i]));
  return photos
    .map((p, i) => ({ p, r: rang.get(p.id) ?? ordre.length + i }))
    .sort((a, b) => a.r - b.r)
    .map((x) => x.p);
}
