// Notifications sur le téléphone de l'équipe (31/12/2026) — partie pure : qui reçoit quoi, quand, et avec quels mots.
// Aucune lecture de base ici (module importable tel quel dans les tests).
//
// Décisions de Loïc : « À faire » et l'équipe sonnent, jamais les candidatures ni les comptes créés ; rien de 21 h à
// 8 h (tout arrive groupé à 8 h) ; aucun nom de personne ni texte de message, l'écran verrouillé est visible de tous.

export type SorteNotif = "a_faire" | "reponses" | "equipe";
export const SORTES: SorteNotif[] = ["a_faire", "reponses", "equipe"];
export type ReglagesAppareil = Record<SorteNotif, boolean>;

export const SILENCE_DEBUT = 21;
export const SILENCE_FIN = 8;

// Entre deux envois d'une même sorte sur un même appareil : ce qui arrive entre-temps part ensemble, en une seule
// notification. Plus court pour l'équipe, où quelqu'un attend souvent une réponse.
export const ECART_MS: Record<SorteNotif, number> = { a_faire: 10 * 60_000, reponses: 10 * 60_000, equipe: 5 * 60_000 };

// On ne lit que ce qui a plus de quelques secondes : une ligne encore en cours d'enregistrement ne peut pas être sautée,
// et un message lu tout de suite sur le site ne fait pas vibrer le téléphone.
export const MARGE_MS = 15_000;

export function heureParis(maintenant: Date): number {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", hour: "2-digit", hourCycle: "h23" }).format(maintenant));
}
export function enSilence(maintenant: Date): boolean {
  const h = heureParis(maintenant);
  return h >= SILENCE_DEBUT || h < SILENCE_FIN;
}

// « 2026-12-31 », à Paris : comparé à l'échéance d'un rappel.
export function jourParis(maintenant: Date): string {
  return new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(maintenant);
}
// 8 h aujourd'hui à Paris. Les rappels dont c'est l'échéance partent au premier passage qui franchit cette heure : le
// repère de l'appareil est avant, le passage après. Une seule fois par jour, sans rien avoir à noter de plus.
export function matinParis(maintenant: Date): number {
  const huitUtc = new Date(`${jourParis(maintenant)}T0${SILENCE_FIN}:00:00Z`);
  return huitUtc.getTime() - (heureParis(huitUtc) - SILENCE_FIN) * 3_600_000;
}

export function tropTot(dernierEnvoi: string | null, sorte: SorteNotif, maintenant: Date): boolean {
  return !!dernierEnvoi && maintenant.getTime() - new Date(dernierEnvoi).getTime() < ECART_MS[sorte];
}

// Le serveur va écrire à cette adresse, donnée par le navigateur : seulement celles des services de notifications connus
// (Apple, Google, Mozilla, Microsoft), jamais une adresse quelconque.
const SERVICES = ["fcm.googleapis.com", "web.push.apple.com", "updates.push.services.mozilla.com"];
const FAMILLES = [".push.apple.com", ".push.services.mozilla.com", ".notify.windows.com"];
export function endpointAutorise(endpoint: unknown): endpoint is string {
  if (typeof endpoint !== "string" || endpoint.length > 1000) return false;
  try {
    const url = new URL(endpoint);
    if (url.protocol !== "https:" || url.port || url.username || url.password) return false;
    return SERVICES.includes(url.hostname) || FAMILLES.some((f) => url.hostname.endsWith(f));
  } catch {
    return false;
  }
}

// ——— Qui voit quoi : les mêmes règles que la cloche et la fenêtre d'équipe, pour des comptes sans session ouverte. ———

export type Compte = { id: string; role: string; comedien_pool_id: string | null };
export type ProjetNotif = { id: string; nom: string; owner_id: string | null };
export type Adhesion = { profile_id: string; projet_id: string; created_at: string };

export type Portee = { projets: Set<string>; equipeId: string };

export function porteeDuCompte(compte: Compte, projets: ProjetNotif[], adhesions: Adhesion[], cheffes: Map<string, string | null>): Portee {
  const invites = adhesions.filter((a) => a.profile_id === compte.id);
  const ouverts = new Set(projets.map((p) => p.id));
  const ids = new Set(invites.map((a) => a.projet_id).filter((id) => ouverts.has(id)));
  if (compte.role === "chef") {
    for (const p of projets) if (p.owner_id === compte.id) ids.add(p.id);
    return { projets: ids, equipeId: compte.comedien_pool_id ?? compte.id };
  }
  // Assistant·e : l'équipe de la première cheffe qui l'a invité·e (même règle que `equipesModeles`), projet archivé
  // compris — `cheffes` donne la cheffe de chaque projet où iel est invité·e.
  const premiere = [...invites].sort((a, b) => a.created_at.localeCompare(b.created_at)).map((a) => cheffes.get(a.projet_id)).find((c) => !!c);
  return { projets: ids, equipeId: premiere ?? compte.id };
}

// ——— Les mots. Jamais le titre de la notification (il porte un nom) : la sorte, le nombre, le projet. ———

export type Envoi = { title: string; body: string; url: string };

export type NotifAFaire = { type: string; titre: string; lien: string | null; projet_id: string | null };

type Genre = { un: string; plusieurs: string; emoji: string };
const GENRES: { quand: (n: NotifAFaire) => boolean; genre: Genre }[] = [
  { quand: (n) => n.type === "casting" && n.titre.startsWith("🤝"), genre: { un: "proposition d'agent", plusieurs: "propositions d'agents", emoji: "🤝" } },
  { quand: (n) => n.type === "casting", genre: { un: "selftape reçue", plusieurs: "selftapes reçues", emoji: "🎬" } },
  { quand: (n) => n.type === "validation", genre: { un: "retour de la MES", plusieurs: "retours de la MES", emoji: "🎥" } },
  { quand: (n) => n.type === "partage" && n.titre.startsWith("🧥"), genre: { un: "retour sur les tenues", plusieurs: "retours sur les tenues", emoji: "🧥" } },
  { quand: (n) => n.type === "partage" && /: « (?:Oui|Peut-être|Non) » pour /.test(n.titre), genre: { un: "avis du réal", plusieurs: "avis du réal", emoji: "🎬" } },
  { quand: (n) => n.type === "partage", genre: { un: "commentaire sur un lien partagé", plusieurs: "commentaires sur un lien partagé", emoji: "💬" } },
];
const AUTRE: Genre = { un: "nouveauté à regarder", plusieurs: "nouveautés à regarder", emoji: "⚡" };

const compter = (n: number, g: { un: string; plusieurs: string }) => `${n} ${n > 1 ? g.plusieurs : g.un}`;

function nomsProjets(ids: (string | null)[], projets: ReadonlyMap<string, string>): string {
  const noms = [...new Set(ids.map((id) => (id ? projets.get(id) : null)).filter((n): n is string => !!n))];
  return noms.length > 3 ? `${noms.slice(0, 3).join(", ")} et ${noms.length - 3} autre${noms.length > 4 ? "s" : ""}` : noms.join(", ");
}

// Seulement une page du site.
const pageInterne = (lien: string | null) => (lien && lien.startsWith("/") && !lien.startsWith("//") && !lien.includes("\\") ? lien : null);

export function phraseAFaire(notifs: NotifAFaire[], projets: ReadonlyMap<string, string>): Envoi | null {
  if (notifs.length === 0) return null;
  const parGenre = new Map<Genre, number>();
  for (const n of notifs) {
    const genre = GENRES.find((g) => g.quand(n))?.genre ?? AUTRE;
    parGenre.set(genre, (parGenre.get(genre) ?? 0) + 1);
  }
  const ou = nomsProjets(notifs.map((n) => n.projet_id), projets);
  // Une seule nouveauté : droit à la carte concernée. Plusieurs : le panneau de la cloche, qui les liste.
  const url = (notifs.length === 1 && pageInterne(notifs[0].lien)) || "/notifs";
  if (parGenre.size === 1) {
    const [[genre, n]] = parGenre;
    return { title: `${genre.emoji} ${compter(n, genre)}`, body: ou, url };
  }
  const detail = [...parGenre].sort((a, b) => b[1] - a[1]).map(([g, n]) => compter(n, g)).join(", ");
  return { title: `⚡ ${notifs.length} nouveautés à regarder`, body: ou ? `${detail} · ${ou}` : detail, url };
}

export function phraseReponses(reponses: { figurant_id: string; projet_id: string | null }[], projets: ReadonlyMap<string, string>): Envoi | null {
  if (reponses.length === 0) return null;
  const personnes = new Set(reponses.map((r) => r.figurant_id));
  return {
    title: personnes.size > 1 ? `💬 ${personnes.size} profils ont répondu` : "💬 1 profil a répondu",
    body: nomsProjets(reponses.map((r) => r.projet_id), projets),
    url: personnes.size > 1 ? "/bookings" : `/figurants/${reponses[0].figurant_id}`,
  };
}

// `cle` : « general » ou l'identifiant du projet, comme dans la fenêtre d'équipe. Du plus récent au plus ancien.
// `echeances` : rappels à faire aujourd'hui, une fois, le matin.
export function phraseEquipe(
  messages: { cle: string }[],
  rappels: { cle: string }[],
  projets: ReadonlyMap<string, string>,
  echeances: { cle: string }[] = []
): Envoi | null {
  const m = messages.length;
  const r = rappels.length;
  const e = echeances.length;
  if (m + r + e === 0) return null;
  const cles = [...new Set([...echeances, ...messages, ...rappels].map((x) => x.cle))];
  const noms = cles.map((c) => (c === "general" ? "Général" : projets.get(c))).filter((n): n is string => !!n);
  const morceaux = [
    e > 0 ? (e > 1 ? `${e} rappels à faire aujourd'hui` : "1 rappel à faire aujourd'hui") : null,
    m > 0 ? (m > 1 ? `${m} messages de l'équipe` : "1 message de l'équipe") : null,
    r > 0 ? (r > 1 ? `${r} rappels pour toi` : "1 rappel pour toi") : null,
  ].filter((x): x is string => x !== null);
  const emoji = e > 0 ? "⏰" : m > 0 ? "👥" : "✅";
  return {
    title: `${emoji} ${morceaux.length > 1 ? `${morceaux.slice(0, -1).join(", ")} et ${morceaux.at(-1)}` : morceaux[0]}`,
    body: noms.length > 3 ? `${noms.slice(0, 3).join(", ")}…` : noms.join(", "),
    url: `/notifs?equipe=${m > 0 && e === 0 ? encodeURIComponent(messages[0].cle) : "rappels"}`,
  };
}

// Paramètre d'adresse posé par /notifs pour ouvrir la cloche ou la fenêtre d'équipe à l'arrivée sur le tableau de bord.
export function ouvertureEquipe(valeur: unknown): string | null {
  return typeof valeur === "string" && /^(?:general|rappels|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i.test(valeur) ? valeur : null;
}
