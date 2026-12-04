// Mail envoyé aux agents avec leur lien. Fonctions pures (testables seules) :
// {agent}, {projet}, {lien}, {signature} sont remplacés pour chaque agent.

export const SUJET_AGENT_PAR_DEFAUT = "Rôles à pourvoir — {projet}";

export type ProjetPourMailAgent = {
  type?: string | null;
  diffuseur?: string | null;
  societe_production?: string | null;
  date_debut?: string | null;
  date_fin?: string | null;
  lieu?: string | null;
  confidentiel?: boolean | null;
};

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

// « 2027-02-15 » → { j: 15, mois: "février", an: 2027 }, ou null si la date est illisible.
function lireDate(iso: string | null | undefined): { j: number; mois: string; an: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  if (!m) return null;
  const mois = MOIS[Number(m[2]) - 1];
  return mois ? { j: Number(m[3]), mois, an: Number(m[1]) } : null;
}

function plein(valeur: string | null | undefined): string | null {
  const v = (valeur ?? "").trim();
  return v ? v : null;
}

/** « entre le 15 février et le 18 avril 2027 », « à partir du 15 février 2027 », ou null sans date. */
export function periodeTournage(debut: string | null | undefined, fin: string | null | undefined): string | null {
  const d = lireDate(debut);
  const f = lireDate(fin);
  if (d && f && (d.j !== f.j || d.mois !== f.mois || d.an !== f.an)) {
    const premier = d.an === f.an ? `${d.j === 1 ? "1er" : d.j} ${d.mois}` : `${d.j === 1 ? "1er" : d.j} ${d.mois} ${d.an}`;
    return `entre le ${premier} et le ${f.j === 1 ? "1er" : f.j} ${f.mois} ${f.an}`;
  }
  const seule = d ?? f;
  return seule ? `le ${seule.j === 1 ? "1er" : seule.j} ${seule.mois} ${seule.an}` : null;
}

const GENRE_PROJET: Record<string, string> = { Film: "projet de film", Série: "projet de série", Publicité: "projet de publicité", Clip: "projet de clip" };

/**
 * Message de départ du mail aux agents, avec ce que l'on sait du projet (type, diffuseur, production, dates, lieu).
 * Chaque ligne dont l'information manque disparaît ; {agent}, {projet}, {lien} et {signature} restent à remplir
 * pour chaque agent. C'est une base : l'équipe la modifie selon le projet avant l'envoi.
 * Projet confidentiel : ni diffuseur, ni production, ni lieu dans le texte.
 */
export function corpsAgentParDefaut(projet: ProjetPourMailAgent | null = null): string {
  const confidentiel = projet?.confidentiel === true;
  const genre = (projet?.type && GENRE_PROJET[projet.type]) || "projet";
  const diffuseur = confidentiel ? null : plein(projet?.diffuseur);
  const production = confidentiel ? null : plein(projet?.societe_production);
  const details = [diffuseur ? `diffusé sur ${diffuseur}` : null, production ? `produit par ${production}` : null].filter(Boolean).join(" et ");
  const presentation = `Nous nous occupons du casting des petits rôles pour le ${genre} « {projet} »${details ? `, ${details}` : ""}.`;

  const periode = periodeTournage(projet?.date_debut, projet?.date_fin);
  const lieu = confidentiel ? null : plein(projet?.lieu);
  const tournage = periode || lieu ? `Le tournage est prévu ${[periode, lieu ? `à ${lieu}` : null].filter(Boolean).join(" ")}.` : null;

  return [
    "Bonjour {agent},",
    "",
    presentation,
    ...(tournage ? ["", tournage] : []),
    "",
    "Nous te contactons car nous avons développé un site qui référence tous les rôles à caster pour le projet, avec un lien personnel qui te permet de nous présenter un ou plusieurs talents de ton agence si tu penses qu'ils correspondent au rôle.",
    "",
    "Voici ton lien personnel (nous sommes les seuls à pouvoir visualiser tes propositions) :",
    "",
    "{lien}",
    "",
    "Si besoin, n'hésite pas à nous contacter directement.",
    "",
    "Au plaisir de collaborer ensemble :)",
    "",
    "{signature}",
  ].join("\n");
}

export const CORPS_AGENT_PAR_DEFAUT = corpsAgentParDefaut();

export function composerMailAgent(
  modele: string,
  valeurs: { agent: string; projet: string; lien: string; signature: string }
): string {
  const rempli = modele
    .replaceAll("{agent}", valeurs.agent)
    .replaceAll("{projet}", valeurs.projet)
    .replaceAll("{lien}", valeurs.lien)
    .replaceAll("{signature}", valeurs.signature);
  // Sans {lien} dans le message, l'agent ne pourrait pas ouvrir son espace : on l'ajoute.
  const avecLien = modele.includes("{lien}") ? rempli : `${rempli.trimEnd()}\n\n${valeurs.lien}`;
  return avecLien.trim();
}

export type ProfilTraite = { nom: string; role: string };

export const SUJET_RETOUR_AGENT_PAR_DEFAUT = "Vos propositions — {projet}";

/**
 * Retour fait à un agent sur ses propositions déjà traitées. {agent}, {projet} et {signature}
 * restent à remplir (à l'envoi). Une partie vide disparaît ; sans aucun profil traité, un simple remerciement.
 */
export function corpsRetourAgentParDefaut(retenus: ProfilTraite[], refuses: ProfilTraite[]): string {
  const liste = (l: ProfilTraite[]) => l.map((p) => `- ${p.nom} — ${p.role}`).join("\n");
  const blocs = [
    "Bonjour {agent},",
    "Merci pour vos propositions pour « {projet} ».",
    retenus.length ? `Profils retenus :\n${liste(retenus)}` : null,
    refuses.length ? `Profils que nous ne gardons pas pour cette fois :\n${liste(refuses)}` : null,
    "N'hésitez pas à nous proposer d'autres profils depuis votre lien.",
    "{signature}",
  ];
  return blocs.filter((b): b is string => !!b).join("\n\n");
}

/** Remplit {agent}, {projet} et {signature} d'un message de retour (pas de lien ajouté, contrairement au mail d'invitation). */
export function composerRetourAgent(modele: string, valeurs: { agent: string; projet: string; signature: string }): string {
  return modele
    .replaceAll("{agent}", valeurs.agent)
    .replaceAll("{projet}", valeurs.projet)
    .replaceAll("{signature}", valeurs.signature)
    .trim();
}
