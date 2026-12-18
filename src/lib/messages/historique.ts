// Historique des messages d'un profil, rangé au lieu d'un seul fil : par journée, puis par message envoyé, chaque
// message avec les réponses qu'il a reçues (18/12/2026, Loïc : « retrouver l'historique »).
// Fichier sans dépendance : lu tel quel par les tests.

export type MessageHistorique = {
  id: string;
  sender: "staff" | "figurant";
  created_at: string;
  corps?: string;
  // Date de la journée du booking auquel le message est rattaché (null : message hors journée, ou réponse).
  journee?: string | null;
};

export type EnvoiHistorique = {
  titre: string;
  envoyeLe: string | null;
  relanceLe: string | null;
  // Le texte du message d'info tel qu'il est parti à cette personne (variables remplacées) : le moyen le plus sûr de
  // le reconnaître dans l'historique. Sans lui, ou si une variable a changé depuis, on rapproche par l'heure.
  texte?: string;
  creeLe?: string | null;
};

export type FilHistorique<M> = {
  cle: string;
  // Le message de l'équipe qui ouvre le fil ; null quand la personne a écrit sans qu'on lui ait rien envoyé avant.
  message: M | null;
  // Ses réponses, de la plus ancienne à la plus récente.
  reponses: M[];
  journee: string | null;
  // Nom donné au message d'info (« Parking », « Horaire avancé »…) quand c'en est un.
  titreEnvoi: string | null;
  relance: boolean;
  // Date du dernier mouvement du fil (message ou réponse).
  dernierLe: string;
};

export type GroupeHistorique<M> = { journee: string | null; ici: boolean; fils: FilHistorique<M>[] };

// Un message d'info suivi et son mail partent à quelques secondes d'écart : on les rapproche par l'heure.
const ECART_MAX_MS = 2 * 60 * 1000;
const proche = (a: string, b: string | null) => !!b && Math.abs(new Date(a).getTime() - new Date(b).getTime()) <= ECART_MAX_MS;

export function rangerHistorique<M extends MessageHistorique>(
  messages: M[],
  journeeIci: string,
  envois: EnvoiHistorique[] = []
): GroupeHistorique<M>[] {
  const ordre = [...messages].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
  const fils: FilHistorique<M>[] = [];
  let courant: FilHistorique<M> | null = null;
  const vus = new Map<EnvoiHistorique, number>();
  for (const m of ordre) {
    if (m.sender === "staff") {
      const corps = (m.corps ?? "").trim();
      const envoi =
        envois.find((e) => !!e.texte?.trim() && corps.startsWith(e.texte.trim())) ??
        envois.find((e) => proche(m.created_at, e.envoyeLe)) ??
        envois.find((e) => proche(m.created_at, e.relanceLe)) ??
        envois.find((e) => proche(m.created_at, e.creeLe ?? null));
      // Le même message d'info reparti plus tard à la même personne : c'est une relance.
      const dejaVu = envoi ? (vus.get(envoi) ?? 0) : 0;
      if (envoi) vus.set(envoi, dejaVu + 1);
      courant = {
        cle: m.id,
        message: m,
        reponses: [],
        journee: m.journee ?? null,
        titreEnvoi: envoi?.titre ?? null,
        relance: dejaVu > 0,
        dernierLe: m.created_at,
      };
      fils.push(courant);
    } else if (courant) {
      // Une réponse se range sous le dernier message qu'on lui a envoyé.
      courant.reponses.push(m);
      courant.dernierLe = m.created_at;
    } else {
      courant = { cle: m.id, message: null, reponses: [m], journee: m.journee ?? null, titreEnvoi: null, relance: false, dernierLe: m.created_at };
      fils.push(courant);
    }
  }

  const parJournee = new Map<string | null, FilHistorique<M>[]>();
  for (const f of fils) {
    const liste = parJournee.get(f.journee);
    if (liste) liste.push(f);
    else parJournee.set(f.journee, [f]);
  }
  // La journée ouverte d'abord, puis les autres de la plus récente à la plus ancienne, puis ce qui n'a pas de journée.
  const rang = (j: string | null) => (j === journeeIci ? 0 : j === null ? 2 : 1);
  return [...parJournee.entries()]
    .sort(([a], [b]) => rang(a) - rang(b) || (b ?? "").localeCompare(a ?? ""))
    .map(([journee, liste]) => ({
      journee,
      ici: journee === journeeIci,
      // Dans une journée : le plus récent en haut.
      fils: liste.sort((a, b) => b.dernierLe.localeCompare(a.dernierLe)),
    }));
}
