// Mails de la journée de booking (convocation, message libre) : la personne les reçoit sur son email. Quand elle n'a
// pas de coordonnées (comédien·ne envoyé·e par un agent), le mail part à son agent (08/12/2026, demande de Loïc).
// Le lien d'espace perso, lui, ne part jamais à l'agent : il ouvre le compte de la personne.

type Contact = { email: string | null; agent_email?: string | null } | null | undefined;

export function destinataireMailBooking(f: Contact): { email: string; versAgent: boolean } | null {
  const perso = f?.email?.trim();
  if (perso) return { email: perso, versAgent: false };
  const agent = f?.agent_email?.trim();
  return agent ? { email: agent, versAgent: true } : null;
}
