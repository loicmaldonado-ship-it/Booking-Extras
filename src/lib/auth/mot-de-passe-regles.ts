// Mots de passe de l'ÉQUIPE (les comptes candidats ont leur propre règle). Ne concerne que les nouveaux mots de
// passe : les anciens, même plus courts, restent acceptés à la connexion.
export const MOT_DE_PASSE_EQUIPE_MIN = 12;

export function motDePasseEquipeAssezLong(motDePasse: string): boolean {
  return motDePasse.length >= MOT_DE_PASSE_EQUIPE_MIN;
}

export function aideMotDePasseEquipe(motDePasse: string): string {
  const manque = MOT_DE_PASSE_EQUIPE_MIN - motDePasse.length;
  if (manque <= 0) return "✓ Assez long.";
  if (motDePasse.length === 0) return `${MOT_DE_PASSE_EQUIPE_MIN} caractères minimum. Une petite phrase marche très bien.`;
  return `Encore ${manque} caractère${manque > 1 ? "s" : ""}.`;
}

// Supabase répond en anglais : traduit les refus que l'on peut rencontrer en choisissant un mot de passe.
export function messageErreurMotDePasse(erreur: { code?: string; reasons?: readonly string[] }): string {
  if (erreur.code === "weak_password") {
    return erreur.reasons?.includes("pwned")
      ? "Ce mot de passe a déjà fuité sur un autre site. Choisis-en un autre."
      : `Ce mot de passe est trop simple. Choisis-en un plus long, d'au moins ${MOT_DE_PASSE_EQUIPE_MIN} caractères.`;
  }
  if (erreur.code === "same_password") return "C'est déjà ton mot de passe actuel. Choisis-en un autre.";
  if (erreur.code === "over_request_rate_limit") return "Trop d'essais en peu de temps. Réessaie dans quelques minutes.";
  return "Le mot de passe n'a pas pu être enregistré. Réessaie, ou demande un nouveau lien.";
}
