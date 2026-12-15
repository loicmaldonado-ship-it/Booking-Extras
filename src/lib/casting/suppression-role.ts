// Sécurité à la suppression d'un rôle du Casting (15/12/2026, demande de Loïc après la suppression par erreur d'un rôle
// qui contenait déjà des profils : le bouton supprimait tout, tout de suite, sans rien demander).
// - Un rôle vide : une fenêtre de confirmation.
// - Un rôle qui contient des profils (ou des passages en présentiel) : il faut écrire le nom du rôle. La règle est
//   vérifiée côté serveur aussi : un écran dépassé ou un appel direct ne passent pas.

// Comparaison tolérante : on ne piège pas sur une majuscule, un accent ou un espace en trop.
function normaliser(texte: string): string {
  return texte
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[’`]/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function nomDeRoleConfirme(saisi: string | null | undefined, nom: string): boolean {
  const attendu = normaliser(nom);
  return attendu.length > 0 && normaliser(saisi ?? "") === attendu;
}

export function suppressionDemandeLeNom(profils: number, presentiel: number): boolean {
  return profils > 0 || presentiel > 0;
}

const pluriel = (n: number, un: string, plusieurs: string) => `${n} ${n > 1 ? plusieurs : un}`;

// Ce que contient le rôle, en clair, pour le message de refus.
export function contenuDuRole(profils: number, presentiel: number): string {
  const morceaux = [
    profils > 0 ? pluriel(profils, "profil", "profils") : null,
    presentiel > 0 ? pluriel(presentiel, "passage en présentiel", "passages en présentiel") : null,
  ].filter(Boolean);
  return morceaux.join(" et ");
}
