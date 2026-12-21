/** Validation côté serveur des réponses attendues pour l'annonce chargée en base. */
export type CandidatureChoices = {
  // precision_texte : la précision d'une question « si oui, précise » (vide quand la réponse est non), ou la réponse
  // écrite d'une question ouverte (reponse = null).
  reponses: { annonce_question_id: string; reponse: boolean | null; precision_texte?: string | null }[];
  disponibilites: { annonce_date_id: string; disponible: boolean }[];
};

export const PRECISION_MAX = 300;

export function validateCandidatureChoices(
  formData: FormData,
  questions: readonly { id: string; avec_precision?: boolean; ouverte?: boolean }[],
  dates: readonly { id: string }[]
): ({ ok: true } & CandidatureChoices) | { ok: false; error: string } {
  const read = (key: string): boolean | null => {
    // getAll empêche une requête forgée avec plusieurs valeurs concurrentes.
    const values = formData.getAll(key);
    if (values.length !== 1 || (values[0] !== "oui" && values[0] !== "non")) return null;
    return values[0] === "oui";
  };
  const reponses: CandidatureChoices["reponses"] = [];
  for (const question of questions) {
    if (question.ouverte) {
      const valeurs = formData.getAll(`texte_${question.id}`);
      const texte = valeurs.length === 1 && typeof valeurs[0] === "string" ? valeurs[0].replace(/\s+/g, " ").trim() : "";
      if (!texte) return { ok: false, error: "Merci de répondre à toutes les questions." };
      if (texte.length > PRECISION_MAX) return { ok: false, error: `Ta réponse est trop longue (${PRECISION_MAX} caractères au plus).` };
      reponses.push({ annonce_question_id: question.id, reponse: null, precision_texte: texte });
      continue;
    }
    const reponse = read(`question_${question.id}`);
    if (reponse === null) return { ok: false, error: "Merci de répondre par oui ou non à toutes les questions." };
    if (!question.avec_precision) {
      reponses.push({ annonce_question_id: question.id, reponse });
      continue;
    }
    const valeurs = formData.getAll(`precision_${question.id}`);
    const precision = valeurs.length === 1 && typeof valeurs[0] === "string" ? valeurs[0].replace(/\s+/g, " ").trim() : "";
    if (reponse && !precision) return { ok: false, error: "Merci de préciser ta réponse quand tu réponds oui." };
    if (precision.length > PRECISION_MAX) return { ok: false, error: `Ta précision est trop longue (${PRECISION_MAX} caractères au plus).` };
    reponses.push({ annonce_question_id: question.id, reponse, precision_texte: reponse ? precision : null });
  }
  const disponibilites: CandidatureChoices["disponibilites"] = [];
  for (const date of dates) {
    const disponible = read(`date_${date.id}`);
    if (disponible === null) return { ok: false, error: "Merci d'indiquer oui ou non pour chaque disponibilité." };
    disponibilites.push({ annonce_date_id: date.id, disponible });
  }
  return { ok: true, reponses, disponibilites };
}
