// Documents que la commission ou la production demandent le plus souvent pour un enfant de moins de 16 ans : proposés
// en cases à cocher dans les réglages du projet (27/12/2026). Les deux autorisations parentales ne sont pas dans cette
// liste : elles sont toujours demandées. Tout autre document s'ajoute à la main.
export const PIECES_COURANTES = [
  "Certificat de scolarité",
  "Livret de famille",
  "Pièce d’identité de l’enfant",
  "Pièces d’identité des représentants légaux",
  "Certificat médical",
  "Attestation de sécurité sociale",
  "RIB",
] as const;

export type PieceDemandee = { key: string; label: string };
export type EtatPiece = "manquante" | "a_verifier" | "validee" | "refusee" | "a_revalider";

// Ce qu'il reste à faire sur un dossier, en mots (jamais par la seule couleur).
export function resumeDossier(opts: {
  representantsComplets: boolean;
  reglagesComplets: boolean;
  pieces: { label: string; etat: EtatPiece }[];
}): { complet: boolean; manque: string[]; aVerifier: number } {
  const manque: string[] = [];
  if (!opts.reglagesComplets) manque.push("Réglages du projet (période, commission)");
  if (!opts.representantsComplets) manque.push("Représentants légaux");
  for (const p of opts.pieces) if (p.etat !== "validee" && p.etat !== "a_verifier") manque.push(p.label);
  const aVerifier = opts.pieces.filter((p) => p.etat === "a_verifier").length;
  return { complet: manque.length === 0 && aVerifier === 0, manque, aVerifier };
}
