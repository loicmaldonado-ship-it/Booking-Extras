// Clés des médias retirés du lien réal (casting_entries.medias_masques) : « p:<id photo> » ou « v:<chemin vidéo> ».
// Sans import : lisible par les tests comme par la carte du Casting.
export const clePhotoReel = (photoId: string) => `p:${photoId}`;
export const cleVideoReel = (chemin: string) => `v:${chemin}`;

// Combien de vidéos et de photos d'un profil le·la réal ne voit pas (« 🙈 Pas visible »), comptées parmi celles qui
// existent encore : une clé restée après la suppression d'un média ne compte pas, une photo listée deux fois non plus.
export function mediasMasques(
  masques: readonly string[] | null | undefined,
  chemins: readonly string[],
  photoIds: readonly string[]
): { videos: number; photos: number } {
  const retires = new Set(masques ?? []);
  return {
    videos: new Set(chemins.filter((c) => retires.has(cleVideoReel(c)))).size,
    photos: new Set(photoIds.filter((id) => retires.has(clePhotoReel(id)))).size,
  };
}
