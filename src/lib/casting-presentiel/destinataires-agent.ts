// Convocation au casting présentiel : les comédien·nes envoyé·es par un agent n'ont souvent pas de coordonnées
// personnelles. Comme dans le Casting : le mail part à la personne avec l'agent en copie, ou à l'agent seul quand il
// n'y a pas de contact direct. Pour les textos (pas de « copie » possible), l'agent reçoit son propre texto.
import { nomComplet } from "@/lib/noms";
import type { DestinataireTexto } from "@/lib/textos/telephone";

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

// Un texto pour la personne (si elle a un numéro) et un pour son agent (s'il en a un, numéro différent).
export function destinatairesTexto(
  f: FicheContact,
  texte: string,
  ids: { figurantId: string; projetId?: string | null },
): DestinataireTexto[] {
  if (!f) return [];
  const nom = nomComplet(f);
  const liste: DestinataireTexto[] = [];
  if (f.telephone) liste.push({ nom, telephone: f.telephone, texte, ...ids });
  const telAgent = f.agent_telephone?.trim();
  if (telAgent && telAgent.replace(/\D/g, "") !== (f.telephone ?? "").replace(/\D/g, "")) {
    liste.push({ nom: `Agent de ${nom}${f.agent_nom ? ` (${f.agent_nom})` : ""}`, telephone: telAgent, texte, ...ids });
  }
  if (liste.length === 0) liste.push({ nom, telephone: null, texte, ...ids });
  return liste;
}
