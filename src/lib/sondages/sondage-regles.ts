// Sondage de disponibilités (30/12/2026, Loïc : « 1 3 4 tu peux les lancer ») : règles pures, sans base ni navigateur.
// L'équipe choisit des profils et des dates ; chacun répond par un lien personnel ; les réponses se lisent par date.

export const SONDAGE_DATES_MAX = 31;
export const SONDAGE_DESTINATAIRES_MAX = 150;
export const SONDAGE_MESSAGE_MAX = 600;
// Mails envoyés par appel au serveur : 150 d'un coup dépasseraient le temps permis et s'arrêteraient en route.
export const SONDAGE_PAQUET = 10;

export type DestinataireSondage = {
  id: string;
  figurantId: string;
  prenom: string;
  nom: string;
  email: string | null;
  envoyeLe: string | null;
  erreur: string | null;
  relances: number;
  reponduLe: string | null;
  dispos: string[];
};
export type Sondage = {
  id: string;
  projetId: string;
  dates: string[];
  message: string | null;
  createdAt: string;
  destinataires: DestinataireSondage[];
};

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const dateFr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const JOURS = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];

// Dates propres : au bon format, sans doublon, dans l'ordre.
export function datesValides(dates: string[]): string[] {
  return [...new Set(dates.filter((d) => ISO.test(d) && !Number.isNaN(Date.parse(`${d}T12:00:00Z`))))].sort();
}

// « Mercredi 14/01/2027 ».
export function jourEcrit(iso: string): string {
  return `${JOURS[new Date(`${iso}T12:00:00Z`).getUTCDay()]} ${dateFr(iso)}`;
}

// Le nom d'une demande dans la liste : « 14/01/2027 », « 14/01/2027 et 15/01/2027 », « 3 dates du 14/01/2027 au 20/01/2027 ».
export function titreSondage(dates: string[]): string {
  if (dates.length === 0) return "Aucune date";
  if (dates.length === 1) return dateFr(dates[0]);
  if (dates.length === 2) return `${dateFr(dates[0])} et ${dateFr(dates[1])}`;
  return `${dates.length} dates du ${dateFr(dates[0])} au ${dateFr(dates[dates.length - 1])}`;
}

// Le mail envoyé à la personne (vouvoiement, comme tous les mails aux profils).
export function mailSondage(prenom: string, projetNom: string, dates: string[], lien: string, message: string | null): { sujet: string; corps: string } {
  return {
    sujet: `${projetNom} — êtes-vous disponible ?`,
    corps: [
      `Bonjour ${prenom},`,
      "",
      dates.length > 1
        ? `Pour le tournage « ${projetNom} », nous aimerions savoir si vous êtes disponible aux dates suivantes :`
        : `Pour le tournage « ${projetNom} », nous aimerions savoir si vous êtes disponible à la date suivante :`,
      ...dates.map((d) => `• ${jourEcrit(d)}`),
      ...(message?.trim() ? ["", message.trim()] : []),
      "",
      "Merci de répondre en deux clics sur cette page (sans compte, sans mot de passe) :",
      lien,
      "",
      "Ce n'est pas encore une convocation : nous revenons vers vous si vous êtes retenu·e.",
      "",
      "Merci !",
      "L'équipe casting",
    ].join("\n"),
  };
}

// Les réponses rangées par date, et les personnes qui n'ont pas encore répondu.
export function reponsesParDate(s: Sondage): {
  parDate: { date: string; disponibles: DestinataireSondage[]; indisponibles: DestinataireSondage[] }[];
  sansReponse: DestinataireSondage[];
} {
  const repondu = s.destinataires.filter((d) => d.reponduLe);
  return {
    parDate: s.dates.map((date) => ({
      date,
      disponibles: repondu.filter((d) => d.dispos.includes(date)),
      indisponibles: repondu.filter((d) => !d.dispos.includes(date)),
    })),
    sansReponse: s.destinataires.filter((d) => !d.reponduLe),
  };
}

// « 8 réponses sur 12 ».
export function resumeSondage(s: Sondage): string {
  const n = s.destinataires.filter((d) => d.reponduLe).length;
  return `${n} réponse${n > 1 ? "s" : ""} sur ${s.destinataires.length}`;
}

// Réponse d'une personne : seules les dates du sondage comptent ; chaque date doit avoir sa réponse.
export function reponseValide(datesSondage: string[], reponses: Record<string, boolean>): { ok: true; dispos: string[] } | { ok: false; erreur: string } {
  if (datesSondage.some((d) => typeof reponses[d] !== "boolean")) return { ok: false, erreur: "Réponds pour chaque date avant d'envoyer." };
  return { ok: true, dispos: datesSondage.filter((d) => reponses[d] === true) };
}

export type BilanSondage = { envoyes: number; sansEmail: number; echecs: number };

// Envoie paquet par paquet et additionne. Un paquet qui échoue en entier compte en échecs, les suivants partent quand même.
export async function envoyerParPaquets(
  ids: string[],
  envoyer: (paquet: string[]) => Promise<{ error?: string; bilan?: BilanSondage }>,
  avancement?: (faits: number) => void
): Promise<BilanSondage> {
  const total = { envoyes: 0, sansEmail: 0, echecs: 0 };
  for (let i = 0; i < ids.length; i += SONDAGE_PAQUET) {
    const paquet = ids.slice(i, i + SONDAGE_PAQUET);
    avancement?.(i);
    const res = await envoyer(paquet).catch(() => ({ error: "coupure", bilan: undefined }));
    if (res.bilan) {
      total.envoyes += res.bilan.envoyes;
      total.sansEmail += res.bilan.sansEmail;
      total.echecs += res.bilan.echecs;
    } else total.echecs += paquet.length;
  }
  return total;
}

// Le bilan d'un envoi, en une phrase.
export function bilanEnvoiSondage(r: BilanSondage): string {
  const s = (n: number, un: string, plusieurs: string) => `${n} ${n > 1 ? plusieurs : un}`;
  return `${[
    r.envoyes > 0 ? s(r.envoyes, "demande envoyée", "demandes envoyées") : "Aucune demande envoyée",
    r.sansEmail > 0 ? s(r.sansEmail, "profil sans email", "profils sans email") : null,
    r.echecs > 0 ? `⚠️ ${s(r.echecs, "envoi en échec", "envois en échec")}` : null,
  ]
    .filter(Boolean)
    .join(" · ")}.`;
}
