// Mails du Casting reçus par un agent (en copie, ou seul destinataire sans contact direct).
// 14/12/2026 — Jodie, relayée par Loïc : « dans les mails faudrait que ça mette les noms et prénoms, les agents sont
// perdus quand ils ont deux talents avec le même prénom ». Dès qu'un agent reçoit le mail, {prenom} donne donc
// « Prénom NOM » et le sujet porte le nom complet. Sans agent, rien ne change : la personne lit « Bonjour Prénom ».
import { formatPrenom, nomComplet } from "@/lib/noms";

type Fiche = { prenom?: string | null; nom?: string | null; agent_email?: string | null } | null | undefined;

export function agentRecoitLeMail(f: Fiche): boolean {
  return !!f?.agent_email?.trim();
}

// Valeur de {prenom} dans le sujet et le corps.
export function prenomPourMail(f: Fiche): string {
  return agentRecoitLeMail(f) ? nomComplet(f) || formatPrenom(f?.prenom) : formatPrenom(f?.prenom);
}

// Sujet une fois les mots remplacés : le nom complet à la fin, sauf s'il y est déjà.
export function sujetPourMail(sujet: string, f: Fiche): string {
  const nom = nomComplet(f);
  if (!agentRecoitLeMail(f) || !nom) return sujet;
  const propre = sujet.trim();
  if (propre.toLocaleLowerCase("fr-FR").includes(nom.toLocaleLowerCase("fr-FR"))) return sujet;
  return propre ? `${propre} — ${nom}` : nom;
}

// Une ligne sous le sujet, dans la fenêtre d'envoi, quand au moins un agent est concerné.
export const AIDE_NOM_AGENT =
  "Agent destinataire ou en copie : le mail écrit « Prénom NOM » à la place du prénom et l'ajoute au sujet, pour qu'il sache de quel talent on parle.";
