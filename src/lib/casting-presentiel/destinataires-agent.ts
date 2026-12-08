// Convocation au casting présentiel : les comédien·nes envoyé·es par un agent n'ont souvent pas de coordonnées
// personnelles. Comme dans le Casting : le mail part à la personne avec l'agent en copie, ou à l'agent seul quand il
// n'y a pas de contact direct.

type FicheContact = {
  prenom: string;
  nom: string;
  telephone: string | null;
  email: string | null;
  agent_nom?: string | null;
  agent_email?: string | null;
  agent_telephone?: string | null;
} | null | undefined;

export function joignableParMail(f: FicheContact): boolean {
  return !!(f?.email || f?.agent_email);
}

// Petite mention à côté du nom dans la fenêtre d'envoi (null = rien à signaler).
export function mentionMail(f: FicheContact): string | null {
  if (!f?.email && !f?.agent_email) return "Pas d'email";
  if (!f?.agent_email) return null;
  return f.email ? "— agent en copie" : "— envoyé à l'agent (pas de contact direct)";
}
