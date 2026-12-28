// « 🗂️ Parcours » d'une fiche profil (28/12/2026, demande de Loïc : « qu'on voie facilement sur les fiches qui a fait
// quoi, un système d'archives clair, qu'on voie vite »).
//
// Deux lectures, une seule vue :
//  - ce que la personne a fait chez nous (candidatures, castings, journées, essayages), projet par projet ;
//  - qui de l'équipe a fait le geste, quand la base le sait (messages envoyés, ajouts au casting). Le reste (qui a
//    booké, qui a changé un statut) n'est écrit nulle part : la ligne n'a alors pas de nom, jamais un nom deviné.
//
// Fichier sans accès à la base : les règles seules, testées telles quelles.

export type DonneesParcours = {
  aujourdhui: string; // AAAA-MM-JJ (Paris)
  projets: Record<string, string>; // id → nom affiché (nom de code d'un projet confidentiel)
  bookings: {
    id: string;
    projet_id: string;
    date: string;
    fonction: string | null;
    statut: string;
    created_at: string;
    updated_at: string | null;
    convocation_envoyee_le: string | null;
    reponse_recue_le: string | null;
    reponse_booking_le: string | null;
  }[];
  candidatures: { projet_id: string; annonce: string; created_at: string }[];
  castings: {
    projet_id: string;
    role: string;
    statut: string;
    statutLabel: string;
    created_at: string;
    submitted_at: string | null;
    ajoutePar: string | null;
  }[];
  presentiels: { projet_id: string; role: string | null; jour: string | null; created_at: string; convocation_envoyee_le: string | null; ajoutePar: string | null }[];
  essayages: { projet_id: string; date: string | null }[];
  messages: { projet_id: string | null; booking_id: string | null; created_at: string; sender: string; categorie: string | null; auteur: string | null }[];
};

export type EvenementParcours = {
  quand: string; // ISO (date ou date-heure), sert au tri
  picto: string;
  texte: string;
  // Personne de l'équipe qui a fait le geste, quand la base le sait.
  par: string | null;
};

export type ProjetParcours = {
  id: string;
  nom: string;
  debut: string;
  fin: string;
  // Ce que la personne y a fait, en quelques mots : lu sans déplier.
  resume: string[];
  evenements: EvenementParcours[];
};

export type Parcours = {
  // « En bref » : des phrases courtes, dans l'ordre où on les cherche.
  enBref: string[];
  projets: ProjetParcours[];
};

const SORTIES = new Set(["annulé", "indisponible", "a_annuler"]);
const jour = (iso: string) => iso.slice(0, 10);
const fr = (iso: string) => {
  const [a, m, j] = jour(iso).split("-");
  return `${j}/${m}/${a}`;
};
const pluriel = (n: number, un: string, plusieurs: string) => `${n} ${n > 1 ? plusieurs : un}`;

const MESSAGE_EQUIPE: Record<string, string> = {
  convocation: "Convocation envoyée",
  booking: "Proposition de booking envoyée",
  casting: "Message de casting envoyé",
  espace_perso: "Message sur son espace envoyé",
};
const REPONSE: Record<string, string> = {
  convocation: "A répondu à la convocation",
  booking: "A répondu à la proposition de booking",
  casting: "A répondu au message de casting",
};

/** A tourné : une journée passée, restée confirmée. */
export function aTourne(b: { date: string; statut: string }, aujourdhui: string): boolean {
  return b.date < aujourdhui && b.statut === "confirmé";
}

export function construireParcours(d: DonneesParcours): Parcours {
  const parProjet = new Map<string, EvenementParcours[]>();
  const ajouter = (projetId: string | null, e: EvenementParcours) => {
    if (!projetId || !(projetId in d.projets)) return;
    const liste = parProjet.get(projetId) ?? [];
    liste.push(e);
    parProjet.set(projetId, liste);
  };

  for (const c of d.candidatures) {
    ajouter(c.projet_id, { quand: c.created_at, picto: "📝", texte: `A postulé à l'annonce « ${c.annonce} »`, par: null });
  }
  for (const c of d.castings) {
    ajouter(c.projet_id, { quand: c.created_at, picto: "🎭", texte: `Ajouté·e au casting — ${c.role}`, par: c.ajoutePar });
    if (c.submitted_at) ajouter(c.projet_id, { quand: c.submitted_at, picto: "🎥", texte: `Selftape reçue — ${c.role}`, par: null });
  }
  for (const p of d.presentiels) {
    const quoi = `casting en présentiel${p.jour ? ` du ${fr(p.jour)}` : ""}${p.role ? ` — ${p.role}` : ""}`;
    ajouter(p.projet_id, { quand: p.created_at, picto: "🪑", texte: `Placé·e au ${quoi}`, par: p.ajoutePar });
    if (p.convocation_envoyee_le) ajouter(p.projet_id, { quand: p.convocation_envoyee_le, picto: "✉️", texte: `Convoqué·e au ${quoi}`, par: null });
  }
  for (const e of d.essayages) {
    if (e.date) ajouter(e.projet_id, { quand: e.date, picto: "👗", texte: "Essayage", par: null });
  }

  // Messages : ce sont eux qui disent QUI de l'équipe a écrit. La convocation d'une journée n'est donc pas répétée
  // quand son message est là.
  const convocationsEcrites = new Set<string>();
  const projetDuBooking = new Map(d.bookings.map((b) => [b.id, b.projet_id]));
  for (const m of d.messages) {
    const projetId = m.projet_id ?? (m.booking_id ? (projetDuBooking.get(m.booking_id) ?? null) : null);
    const categorie = m.categorie ?? "libre";
    if (m.sender === "staff") {
      if (categorie === "convocation" && m.booking_id) convocationsEcrites.add(m.booking_id);
      ajouter(projetId, { quand: m.created_at, picto: "✉️", texte: MESSAGE_EQUIPE[categorie] ?? "Message envoyé", par: m.auteur });
    } else {
      ajouter(projetId, { quand: m.created_at, picto: "💬", texte: REPONSE[categorie] ?? "A écrit à l'équipe", par: null });
    }
  }

  for (const b of d.bookings) {
    const pour = `le ${fr(b.date)}${b.fonction ? ` — ${b.fonction}` : ""}`;
    ajouter(b.projet_id, { quand: b.created_at, picto: "📋", texte: `Booké·e pour ${pour}`, par: null });
    if (b.convocation_envoyee_le && !convocationsEcrites.has(b.id)) {
      ajouter(b.projet_id, { quand: b.convocation_envoyee_le, picto: "✉️", texte: `Convocation envoyée pour le ${fr(b.date)}`, par: null });
    }
    if (b.reponse_booking_le) ajouter(b.projet_id, { quand: b.reponse_booking_le, picto: "✅", texte: `A accepté le booking du ${fr(b.date)}`, par: null });
    if (b.reponse_recue_le) ajouter(b.projet_id, { quand: b.reponse_recue_le, picto: "✅", texte: `A bien reçu la convocation du ${fr(b.date)}`, par: null });
    if (SORTIES.has(b.statut)) {
      const mot = b.statut === "indisponible" ? "Indisponible" : b.statut === "a_annuler" ? "À annuler" : "Annulé·e";
      ajouter(b.projet_id, { quand: b.updated_at ?? b.created_at, picto: "🚫", texte: `${mot} pour ${pour}`, par: null });
    } else if (aTourne(b, d.aujourdhui)) {
      ajouter(b.projet_id, { quand: b.date, picto: "🎬", texte: `A tourné ${pour}`, par: null });
    }
  }

  const projets: ProjetParcours[] = [];
  for (const [id, evenements] of parProjet) {
    // Le plus récent en haut. À date égale, l'heure précise passe avant le jour seul (« a tourné »).
    evenements.sort((a, b) => (a.quand < b.quand ? 1 : a.quand > b.quand ? -1 : 0));
    const journees = d.bookings.filter((b) => b.projet_id === id);
    const tournees = journees.filter((b) => aTourne(b, d.aujourdhui)).length;
    const aVenir = journees.filter((b) => b.date >= d.aujourdhui && !SORTIES.has(b.statut)).length;
    const indispos = journees.filter((b) => b.statut === "indisponible").length;
    const sorties = journees.filter((b) => SORTIES.has(b.statut)).length - indispos;
    // Journée passée qui n'a jamais été confirmée : on ne sait pas si la personne a tourné — on le dit tel quel.
    const sansConfirmation = journees.filter((b) => b.date < d.aujourdhui && b.statut !== "confirmé" && !SORTIES.has(b.statut)).length;
    const fonctions = [...new Set(journees.map((b) => b.fonction?.trim()).filter((f): f is string => !!f))];
    const castings = d.castings.filter((c) => c.projet_id === id);
    const resume: string[] = [];
    if (journees.length > 0) {
      const detail = [tournees > 0 ? pluriel(tournees, "tournée", "tournées") : null, aVenir > 0 ? `${aVenir} à venir` : null, sorties > 0 ? pluriel(sorties, "annulée", "annulées") : null, indispos > 0 ? pluriel(indispos, "indisponible", "indisponibles") : null, sansConfirmation > 0 ? `${pluriel(sansConfirmation, "passée", "passées")} sans confirmation` : null]
        .filter(Boolean)
        .join(", ");
      resume.push(`${pluriel(journees.length, "journée", "journées")}${detail ? ` (${detail})` : ""}${fonctions.length > 0 ? ` · ${fonctions.join(", ")}` : ""}`);
    }
    for (const c of castings) resume.push(`Casting — ${c.role} : ${c.statutLabel}`);
    if (journees.length === 0 && castings.length === 0) {
      const n = d.candidatures.filter((c) => c.projet_id === id).length;
      if (n > 0) resume.push(n > 1 ? `${n} candidatures, sans suite pour l'instant` : "A postulé, sans suite pour l'instant");
    }
    projets.push({
      id,
      nom: d.projets[id],
      debut: jour(evenements[evenements.length - 1].quand),
      fin: jour(evenements[0].quand),
      resume,
      evenements,
    });
  }
  // Le projet où il s'est passé quelque chose en dernier vient en premier.
  projets.sort((a, b) => (a.evenements[0].quand < b.evenements[0].quand ? 1 : -1));

  const connus = d.bookings.filter((b) => b.projet_id in d.projets);
  const tournees = connus.filter((b) => aTourne(b, d.aujourdhui));
  const aVenir = connus.filter((b) => b.date >= d.aujourdhui && !SORTIES.has(b.statut));
  const sorties = connus.filter((b) => SORTIES.has(b.statut));
  const castings = d.castings.filter((c) => c.projet_id in d.projets);
  const valides = castings.filter((c) => c.statut === "valide" || c.statut === "confirmé").length;
  const derniere = [...tournees].sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  const prochaine = [...aVenir].sort((a, b) => (a.date < b.date ? -1 : 1))[0];
  const enBref: string[] = [];
  if (projets.length > 0) enBref.push(pluriel(projets.length, "projet", "projets"));
  if (tournees.length > 0) enBref.push(pluriel(tournees.length, "journée tournée", "journées tournées"));
  if (derniere) enBref.push(`Dernière : ${fr(derniere.date)} · ${d.projets[derniere.projet_id]}${derniere.fonction ? ` (${derniere.fonction})` : ""}`);
  if (prochaine) enBref.push(`${aVenir.length} à venir · prochaine le ${fr(prochaine.date)} · ${d.projets[prochaine.projet_id]}`);
  if (castings.length > 0) enBref.push(`${pluriel(castings.length, "casting", "castings")}${valides > 0 ? `, dont ${pluriel(valides, "validé", "validés")}` : ""}`);
  if (sorties.length > 0) enBref.push(pluriel(sorties.length, "annulation ou indisponibilité", "annulations ou indisponibilités"));
  return { enBref, projets };
}
