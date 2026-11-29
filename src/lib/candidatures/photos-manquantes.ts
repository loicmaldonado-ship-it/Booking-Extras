// Une candidature doit avoir une photo pour chacun de ces emplacements. Si l'enregistrement en a perdu en route
// (cas constaté le 29/11/2026 : 18 candidatures avec 0 à 2 photos rattachées alors que la fiche de la personne les
// avait), on complète à l'affichage et à la réparation avec la photo la plus récente de la fiche pour l'emplacement.
export const EMPLACEMENTS_OBLIGATOIRES = ["portrait", "pied", "selfie"] as const;

export type EmplacementObligatoire = (typeof EMPLACEMENTS_OBLIGATOIRES)[number];

export function emplacementsManquants(liees: { emplacement: string }[]): EmplacementObligatoire[] {
  return EMPLACEMENTS_OBLIGATOIRES.filter((e) => !liees.some((l) => l.emplacement === e));
}

// Pour chaque emplacement manquant, la photo la plus récente de la fiche de ce type, pas déjà rattachée.
export function photosAComplete<T extends { id: string; type: string; created_at: string }>(
  liees: { id: string; emplacement: string }[],
  fiche: T[]
): { emplacement: EmplacementObligatoire; photo: T }[] {
  const dejaId = new Set(liees.map((l) => l.id));
  const resultat: { emplacement: EmplacementObligatoire; photo: T }[] = [];
  for (const emplacement of emplacementsManquants(liees)) {
    const candidate = fiche
      .filter((p) => p.type === emplacement && !dejaId.has(p.id))
      .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
    if (!candidate) continue;
    dejaId.add(candidate.id);
    resultat.push({ emplacement, photo: candidate });
  }
  return resultat;
}
