// Photos d'un profil dans un rôle du casting : une photo « principale » par libellé demandé par le rôle (celle qui
// remplit la case), et TOUTES les autres (même libellé en double, libellé hors du rôle, photos ajoutées en plus) en
// supplément. Rien n'est jamais caché : avant, deux photos de même libellé s'écrasaient à l'affichage.
export function repartirPhotos<T extends { id: string; label: string }>(
  photos: T[],
  libellesDuRole: string[]
): { principales: Map<string, T>; supplementaires: T[] } {
  const principales = new Map<string, T>();
  for (const p of photos) {
    if (libellesDuRole.includes(p.label) && !principales.has(p.label)) principales.set(p.label, p);
  }
  const retenues = new Set(Array.from(principales.values()).map((p) => p.id));
  return { principales, supplementaires: photos.filter((p) => !retenues.has(p.id)) };
}

// Libellé donné aux photos que l'équipe ajoute en plus des cases demandées par le rôle.
export const LIBELLE_PHOTO_SUPPLEMENTAIRE = "Photo ajoutée";

// Partie « libellé » du nom de fichier dans le stockage : lettres et chiffres sans accent, tirets entre les mots.
// Le stockage refuse les clés avec accents, espaces ou apostrophes (« Photo ajoutée », « Selfie du jour… »).
export function libellePourNomDeFichier(libelle: string): string {
  const net = libelle
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return net || "photo";
}
