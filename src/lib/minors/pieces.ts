// Pièces justificatives par enfant du formulaire officiel « DRIEETS-IDF-Enfants du Spectacle » (démarche en ligne,
// lu le 27/12/2026), proposées en cases à cocher dans les réglages du projet. L'autorisation parentale n'est pas
// dans cette liste : elle est toujours demandée. Tout autre document s'ajoute à la main.
export const PIECES_COURANTES = [
  "Livret de famille ou acte de naissance (à jour)",
  "Certificat de scolarité ou avis pédagogique",
  "Avis médical d’aptitude",
  "Avis favorable de l’enfant (s’il a plus de 13 ans)",
  "Projet de contrat de travail",
  "Justificatif d’une situation particulière d’autorité parentale",
] as const;
// Précision affichée sous la case (règles écrites dans le formulaire officiel).
export const PRECISIONS_PIECES: Record<string, string> = {
  "Certificat de scolarité ou avis pédagogique": "L’avis pédagogique est requis à partir de 4 jours d’absence scolaire.",
  "Avis médical d’aptitude": "Thalie Santé pour un rôle ou une figuration de 5 jours et plus ; sinon un médecin généraliste en exercice (pédiatre avant 3 ans).",
  "Avis favorable de l’enfant (s’il a plus de 13 ans)": "Se signe aussi au bas de l’autorisation parentale, avec la mention « avis favorable ».",
  "Justificatif d’une situation particulière d’autorité parentale": "Retrait de l’autorité parentale, tutelle, etc.",
};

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
