// D'où vient un profil du Casting (demande de Loïc, 08/12/2026) : proposé par un agent, inscrit·e via le lien du
// rôle, ajouté·e par quelqu'un de l'équipe (Mathieu, Loïc…), avec la date. Texte seul (jamais l'info par la couleur).
import { nomComplet } from "@/lib/noms";

export type OrigineCasting = "equipe" | "ajout_rapide" | "agent" | "lien";

export type OrigineBrute = {
  origine: OrigineCasting | null;
  created_at: string | null;
  candidature_id: string | null;
  booking_id: string | null;
  auteur: { prenom: string | null; nom: string | null } | null;
  agent: { nom: string; agence: string | null } | null;
};

export function dateCourte(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", timeZone: "Europe/Paris" });
}

function par(auteur: OrigineBrute["auteur"]): string {
  const nom = nomComplet(auteur);
  return nom ? ` par ${nom}` : "";
}

// null quand on ne sait rien (profils ajoutés avant le 08/12/2026 sans candidature ni booking d'origine).
export function libelleOrigine(o: OrigineBrute): string | null {
  let texte: string | null = null;
  const source = o.candidature_id ? " depuis sa candidature" : o.booking_id ? " depuis Booking" : "";
  if (o.origine === "agent" || o.agent) {
    const agent = o.agent ? `${o.agent.nom}${o.agent.agence ? ` (${o.agent.agence})` : ""}` : "un agent";
    texte = `🤝 Proposé·e par ${agent}`;
  } else if (o.origine === "lien") {
    texte = "🔗 Inscrit·e via le lien du rôle";
  } else if (o.origine === "ajout_rapide") {
    texte = `⚡ Ajout rapide${par(o.auteur)}`;
  } else if (o.origine === "equipe") {
    texte = `➕ Ajouté·e${par(o.auteur)}${source}`;
  } else if (source) {
    // Ancien profil : on ne sait pas qui, seulement d'où.
    texte = `➕ Ajouté·e${source}`;
  }
  if (!texte) return null;
  const date = o.origine ? dateCourte(o.created_at) : "";
  return date ? `${texte} · le ${date}` : texte;
}

// Présentiel : qui a mis la personne sur la journée.
export function libelleMisAuPresentiel(auteur: OrigineBrute["auteur"], createdAt: string | null): string | null {
  const nom = nomComplet(auteur);
  if (!nom) return null;
  const date = dateCourte(createdAt);
  return `📅 Mis·e au présentiel par ${nom}${date ? ` · le ${date}` : ""}`;
}
