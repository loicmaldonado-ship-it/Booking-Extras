// « ⏱ Décaler la convocation » (30/12/2026, Loïc : « convocation décalée de 30 min à 20 h alors qu'on a déjà convoqué
// tout le monde » ; « il faut un message indispensable pour que les figurants soient au courant »). Règles pures :
// calcul des nouvelles heures et texte du message. L'heure ne change jamais sans le message qui prévient.

export type ModeDecalage = { type: "minutes"; minutes: number } | { type: "heure"; heure: string };
export type CanalDecalage = "email" | "texto";

// Les décalages proposés en un clic (minutes ; négatif = plus tôt).
export const DECALAGES_RAPIDES = [15, 30, 45, 60, -15, -30];
export const DECALAGE_MAX_MINUTES = 240;
export const MOT_DECALAGE_MAX = 400;
// Statuts qui ne viennent pas : ni décalés, ni prévenus.
const HORS_JOURNEE = new Set(["annulé", "indisponible", "a_rebooker"]);
// La phrase du « Bien reçu », la même que celle des messages de l'onglet Messages (relances comprises).
export const PHRASE_BIEN_RECU = "👍 Merci de confirmer la bonne réception en un clic :";

export type PersonneDecalage = {
  bookingId: string;
  figurantId: string | null;
  prenom: string;
  nom: string;
  email: string | null;
  telephone: string | null;
  // « HH:MM » ou null (heure pas encore donnée).
  heure: string | null;
  // La convocation est déjà partie : cette personne doit recevoir le message.
  convoque: boolean;
};

type LigneBooking = {
  id: string;
  figurant_id?: string | null;
  heure_convocation: string | null;
  convocation_envoyee: boolean;
  statut: string;
  figurants: { prenom: string; nom: string; email: string | null; telephone: string | null } | null;
};

// Les personnes d'une journée qu'un décalage concerne (celles qui ne viennent plus sont laissées de côté).
export function personnesDecalage(rows: LigneBooking[]): PersonneDecalage[] {
  return rows
    .filter((r) => !HORS_JOURNEE.has(r.statut))
    .map((r) => ({
      bookingId: r.id,
      figurantId: r.figurant_id ?? null,
      prenom: r.figurants?.prenom ?? "",
      nom: r.figurants?.nom ?? "",
      email: r.figurants?.email ?? null,
      telephone: r.figurants?.telephone ?? null,
      heure: r.heure_convocation ? r.heure_convocation.slice(0, 5) : null,
      convoque: r.convocation_envoyee,
    }));
}

export function statutHorsJournee(statut: string): boolean {
  return HORS_JOURNEE.has(statut);
}

export function heureEnMinutes(heure: string | null): number | null {
  const m = heure ? /^(\d{2}):(\d{2})/.exec(heure) : null;
  if (!m) return null;
  const [h, min] = [Number(m[1]), Number(m[2])];
  return h > 23 || min > 59 ? null : h * 60 + min;
}

export function minutesEnHeure(total: number): string {
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

// « 07h30 » : l'heure telle qu'on la lit sur le site.
export function heureLisible(heure: string): string {
  return heure.slice(0, 5).replace(":", "h");
}

// « 30 minutes », « 1 heure », « 1 h 30 ».
export function dureeEcrite(minutes: number): string {
  const m = Math.abs(minutes);
  if (m < 60) return `${m} minutes`;
  if (m % 60 === 0) return m === 60 ? "1 heure" : `${m / 60} heures`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;
}

// Le décalage demandé tient-il debout ? Renvoie la raison du refus, ou null.
export function erreurMode(mode: ModeDecalage): string | null {
  if (mode.type === "heure") return heureEnMinutes(mode.heure) === null ? "Donne la nouvelle heure (ex. 07:30)." : null;
  if (!Number.isInteger(mode.minutes) || mode.minutes === 0) return "Choisis de combien décaler.";
  if (Math.abs(mode.minutes) > DECALAGE_MAX_MINUTES) return `Pas plus de ${dureeEcrite(DECALAGE_MAX_MINUTES)} de décalage.`;
  return null;
}

// Les nouvelles heures. Un décalage en minutes part de l'heure de chacun (qui n'a pas d'heure n'est pas touché) ;
// une heure précise vaut pour tout le monde. Rien n'est décalé si une seule heure sortait de la journée.
export function calculerDecalage(
  lignes: { id: string; heure: string | null }[],
  mode: ModeDecalage
): { changements: { id: string; ancienne: string | null; nouvelle: string }[]; sansHeure: string[]; erreur: string | null } {
  const refus = erreurMode(mode);
  if (refus) return { changements: [], sansHeure: [], erreur: refus };
  const changements: { id: string; ancienne: string | null; nouvelle: string }[] = [];
  const sansHeure: string[] = [];
  for (const l of lignes) {
    const ancienne = l.heure ? l.heure.slice(0, 5) : null;
    if (mode.type === "heure") {
      const nouvelle = mode.heure.slice(0, 5);
      if (nouvelle !== ancienne) changements.push({ id: l.id, ancienne, nouvelle });
      continue;
    }
    const depart = heureEnMinutes(ancienne);
    if (depart === null) {
      sansHeure.push(l.id);
      continue;
    }
    const arrivee = depart + mode.minutes;
    if (arrivee < 0 || arrivee > 23 * 60 + 59) {
      return { changements: [], sansHeure: [], erreur: `Ce décalage ferait sortir une convocation de la journée (${heureLisible(ancienne!)}).` };
    }
    changements.push({ id: l.id, ancienne, nouvelle: minutesEnHeure(arrivee) });
  }
  return { changements, sansHeure, erreur: null };
}

// « 07h00 → 07h30 · 28 personnes », un groupe par couple d'heures.
export function resumeDecalage(changements: { ancienne: string | null; nouvelle: string }[]): string[] {
  const groupes = new Map<string, number>();
  for (const c of changements) {
    const cle = `${c.ancienne ? heureLisible(c.ancienne) : "sans heure"} → ${heureLisible(c.nouvelle)}`;
    groupes.set(cle, (groupes.get(cle) ?? 0) + 1);
  }
  return [...groupes.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([cle, n]) => `${cle} · ${n} personne${n > 1 ? "s" : ""}`);
}

// « retardée de 30 minutes », « avancée de 15 minutes », « fixée à une nouvelle heure ».
export function phraseDecalage(mode: ModeDecalage): string {
  if (mode.type === "heure") return "fixée à une nouvelle heure";
  return `${mode.minutes > 0 ? "retardée" : "avancée"} de ${dureeEcrite(mode.minutes)}`;
}

// Le libellé d'un choix rapide : « 30 min plus tard », « 1 h plus tard », « 15 min plus tôt ».
export function libelleDecalage(minutes: number): string {
  const m = Math.abs(minutes);
  const duree = m % 60 === 0 ? `${m / 60} h` : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;
  return `${duree} plus ${minutes > 0 ? "tard" : "tôt"}`;
}

// Le message envoyé (vouvoiement). {prenom}, {projet}, {heure} et {signature} sont remplacés pour chaque personne :
// {heure} est sa nouvelle heure, relue sur sa ligne de la journée — une relance redit donc la bonne heure.
export function messageDecalage(params: { dateLongue: string; mode: ModeDecalage; mot: string | null }): { titre: string; sujet: string; corps: string } {
  const mot = params.mot?.trim() ?? "";
  // Au milieu de la phrase, le jour s'écrit sans majuscule (« samedi 19/12/2026 »).
  const jour = params.dateLongue.charAt(0).toLowerCase() + params.dateLongue.slice(1);
  const court = params.mode.type === "heure" ? heureLisible(params.mode.heure) : `${params.mode.minutes > 0 ? "+" : "−"}${libelleDecalage(params.mode.minutes).replace(/ plus (tard|tôt)$/, "")}`;
  return {
    titre: `Changement d'horaire (${court})`,
    sujet: `⚠️ Changement d'horaire – ${params.dateLongue}`,
    corps: [
      "Bonjour {prenom},",
      "",
      `⚠️ Changement d'horaire pour « {projet} », ${jour} : votre convocation est ${phraseDecalage(params.mode)}.`,
      "",
      "Votre nouvelle heure de convocation : {heure}.",
      "",
      "Le reste de votre convocation ne change pas.",
      ...(mot ? ["", mot] : []),
      "",
      "Merci de votre compréhension,",
      "{signature}",
    ].join("\n"),
  };
}

// Le texte reçu par une personne : variables remplacées, puis la demande de « Bien reçu » avec son lien personnel.
export function texteDecalage(corps: string, valeurs: { prenom: string; projet: string; heure: string; signature: string }, lienRecu: string): string {
  const texte = corps
    .replaceAll("{prenom}", valeurs.prenom)
    .replaceAll("{projet}", valeurs.projet)
    .replaceAll("{heure}", valeurs.heure)
    .replaceAll("{signature}", valeurs.signature)
    .trimEnd();
  return `${texte}\n\n${PHRASE_BIEN_RECU} ${lienRecu}`;
}
