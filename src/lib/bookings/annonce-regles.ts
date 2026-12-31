// « ⚠️ Ça a changé depuis l'envoi » (31/12/2026) : ce que la personne a reçu dans sa convocation, comparé à la journée
// telle qu'elle est maintenant. Règles pures : quand le dire, et le message qui prévient.

// Ne viennent plus : rien à leur dire.
const HORS_JOURNEE = new Set(["annulé", "indisponible", "a_rebooker", "a_annuler"]);
const heureLisible = (heure: string) => heure.slice(0, 5).replace(":", "h");

export type LigneAnnoncee = {
  date: string;
  statut: string;
  convocation_envoyee: boolean;
  heure_convocation: string | null;
  annonce_le?: string | null;
  heure_annoncee?: string | null;
  lieu_annonce?: string | null;
};
export type Changement = {
  // avant = null : la convocation est partie sans heure (ou sans lieu).
  heure: { avant: string | null; maintenant: string } | null;
  lieu: { avant: string | null; maintenant: string } | null;
};

const memeLieu = (a: string, b: string) => {
  const simple = (x: string) => x.trim().replace(/\s+/g, " ").toLocaleLowerCase("fr-FR");
  return simple(a) === simple(b);
};

// null : rien à signaler (pas convoqué·e, ne vient plus, journée passée, ou rien n'a bougé).
export function changementDepuisAnnonce(l: LigneAnnoncee, lieuActuel: string | null, aujourdhui: string): Changement | null {
  if (!l.convocation_envoyee || !l.annonce_le || HORS_JOURNEE.has(l.statut) || l.date < aujourdhui) return null;
  const avantH = l.heure_annoncee?.slice(0, 5) || null;
  const maintenantH = l.heure_convocation?.slice(0, 5) || null;
  const avantL = l.lieu_annonce?.trim() || null;
  const maintenantL = lieuActuel?.trim() || null;
  const heure = maintenantH && maintenantH !== avantH ? { avant: avantH, maintenant: maintenantH } : null;
  const lieu = maintenantL && !(avantL && memeLieu(avantL, maintenantL)) ? { avant: avantL, maintenant: maintenantL } : null;
  return heure || lieu ? { heure, lieu } : null;
}

// Sur la carte : « convoqué·e à 07h00, maintenant 07h30 ».
export function phrasesChangement(c: Changement): string[] {
  return [
    ...(c.heure ? [`${c.heure.avant ? `Convoqué·e à ${heureLisible(c.heure.avant)}` : "Convoqué·e sans heure"}, maintenant ${heureLisible(c.heure.maintenant)}`] : []),
    ...(c.lieu ? [`${c.lieu.avant ? "Le lieu a changé" : "Convoqué·e sans lieu"} : ${c.lieu.maintenant}`] : []),
  ];
}

// Le message (vouvoiement). {heure} et {lieu} sont remplacés pour chacun par ceux de la journée. Une ligne n'est là que
// si au moins une des personnes est concernée ; elle redit alors la bonne information aux autres.
export function messageChangement(params: { dateLongue: string; changements: Changement[]; mot: string | null }): { titre: string; sujet: string; corps: string; heure: boolean; lieu: boolean } {
  const heure = params.changements.some((c) => c.heure);
  const lieu = params.changements.some((c) => c.lieu);
  const jour = params.dateLongue.charAt(0).toLowerCase() + params.dateLongue.slice(1);
  const mot = params.mot?.trim() ?? "";
  const quoi = heure && lieu ? "l'heure et le lieu de rendez-vous" : heure ? "l'heure" : "le lieu de rendez-vous";
  return {
    titre: `Convocation modifiée (${heure && lieu ? "heure et lieu" : heure ? "heure" : "lieu"})`,
    sujet: `⚠️ Convocation modifiée – ${params.dateLongue}`,
    heure,
    lieu,
    corps: [
      "Bonjour {prenom},",
      "",
      `⚠️ Votre convocation pour « {projet} », ${jour}, a été modifiée : merci de bien noter ${quoi}.`,
      "",
      ...(heure ? ["Heure de convocation : {heure}."] : []),
      ...(lieu ? ["Lieu de rendez-vous : {lieu}"] : []),
      "",
      "Le reste de votre convocation ne change pas.",
      ...(mot ? ["", mot] : []),
      "",
      "Merci de votre compréhension,",
      "{signature}",
    ].join("\n"),
  };
}

// Ce que le message annonce à une personne, gardé sur sa ligne de suivi. null si la forme est invalide.
export function annonceValide(a: unknown): { heure?: string; lieu?: string } | null {
  if (!a || typeof a !== "object" || Array.isArray(a)) return null;
  const { heure, lieu } = a as { heure?: unknown; lieu?: unknown };
  const propre: { heure?: string; lieu?: string } = {};
  if (typeof heure === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(heure)) propre.heure = heure;
  if (typeof lieu === "string" && lieu.trim() && lieu.length <= 500) propre.lieu = lieu.trim();
  return propre.heure || propre.lieu ? propre : null;
}
