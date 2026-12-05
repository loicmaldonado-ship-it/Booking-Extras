// Profils recherchés dans une annonce (« Couple », « Agent de sécurité »…). Un profil « à deux » fait saisir aussi le
// ou la partenaire dans le formulaire : une seule candidature, deux fiches.
export type AnnonceProfil = { id: string; annonce_id: string; nom: string; a_deux: boolean; ordre: number };

export const PROFIL_NOM_MAX = 60;

// Suggestions proposées à la cheffe (un clic remplit le champ).
export const PROFILS_SUGGERES: { nom: string; a_deux: boolean }[] = [
  { nom: "Couple", a_deux: true },
  { nom: "Agent de sécurité", a_deux: false },
];

export function emojiProfil(p: Pick<AnnonceProfil, "a_deux">): string {
  return p.a_deux ? "👫" : "🎭";
}
