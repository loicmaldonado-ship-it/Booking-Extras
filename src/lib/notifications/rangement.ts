import type { AppNotification, CandidatureATrier, NotificationType } from "./types";

// Rangement de la cloche (10/12/2026, demande de Loïc : « un peu des trois ») :
// - par importance : « À faire » (ce qui attend une action de l'équipe) puis « Pour info » ;
// - par projet à l'intérieur de chaque partie ;
// - le jour sur chaque ligne, et ce qui est déjà lu et plus vieux qu'hier rangé dans « Plus ancien ».
// Une seule ligne par sorte de notification et par annonce (candidatures) ou projet (le reste), lues et non lues
// ensemble (« dont N nouvelles »). Le nombre de candidatures à trier est sur la ligne de l'annonce.

export const TYPES_A_FAIRE: NotificationType[] = ["casting", "validation", "partage", "reponse"];

export type LigneNotif = {
  cle: string;
  type: NotificationType;
  titre: string;
  // Annonce (candidatures) : affichée sur la ligne, le projet étant déjà le titre du bloc.
  annonceTitre: string | null;
  lien: string | null;
  nbNonLus: number;
  latestAt: string | null;
  items: AppNotification[];
  aTrier: number;
  projetId: string | null;
  projetNom: string;
};

export type BlocProjet = { projetId: string | null; projetNom: string; lignes: LigneNotif[] };

export type PanneauRange = { aFaire: BlocProjet[]; pourInfo: BlocProjet[]; ancien: LigneNotif[] };

export type AnnonceATrier = CandidatureATrier & { projet_id: string | null };

function plural(n: number, singulier: string, pluriel: string) {
  return `${n.toLocaleString("fr-FR")} ${n > 1 ? pluriel : singulier}`;
}

// Avis Oui / Peut-être / Non donné sur le lien réal (texte écrit par src/lib/casting/reel.ts).
const AVIS_REAL = /: « (?:Oui|Peut-être|Non) » pour /;

// Liens partagés : on dit ce que c'est (27/12/2026 — cinq « Peut-être » du réal s'appelaient « 5 commentaires »).
function titrePartage(items: AppNotification[]): string {
  const avis = items.filter((n) => AVIS_REAL.test(n.titre)).length;
  const tenues = items.filter((n) => n.titre.startsWith("🧥")).length;
  const commentaires = items.length - avis - tenues;
  if (avis === 0 && tenues === 0) return plural(commentaires, "commentaire sur un lien partagé", "commentaires sur des liens partagés");
  const morceaux = [
    avis > 0 ? `${avis.toLocaleString("fr-FR")} avis du réal` : null,
    commentaires > 0 ? plural(commentaires, "commentaire", "commentaires") : null,
    tenues > 0 ? plural(tenues, "retour sur les tenues", "retours sur les tenues") : null,
  ].filter((m): m is string => m !== null);
  return morceaux.length > 1 ? `${morceaux.slice(0, -1).join(", ")} et ${morceaux[morceaux.length - 1]}` : morceaux[0];
}

function titreLigne(type: NotificationType, items: AppNotification[]): string {
  const total = items.length;
  if (type === "candidature") return plural(total, "candidature reçue", "candidatures reçues");
  if (type === "casting") return plural(total, "envoi de casting", "envois de casting");
  if (type === "partage") return titrePartage(items);
  if (type === "validation") return plural(total, "retour de la MES", "retours de la MES");
  if (type === "compte_cree") return plural(total, "compte candidat créé", "comptes candidat créés");
  return plural(total, "réponse", "réponses");
}

// Début d'hier, heure de Paris, en ISO : ce qui est lu et plus ancien part dans « Plus ancien ».
export function debutHierParis(maintenant: Date): string {
  const jour = new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(maintenant.getTime() - 24 * 3600 * 1000)
  );
  // Minuit à Paris : on part de minuit UTC et on corrige du décalage de Paris ce jour-là.
  const minuitUtc = new Date(`${jour}T00:00:00Z`);
  const heureParis = Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", hour: "2-digit", hourCycle: "h23" }).format(minuitUtc)
  );
  return new Date(minuitUtc.getTime() - heureParis * 3600 * 1000).toISOString();
}

export function rangerNotifications(
  notifs: AppNotification[],
  annonceTitres: Map<string, string>,
  projetNoms: Map<string, string>,
  aTrier: AnnonceATrier[],
  maintenant: Date
): PanneauRange {
  const nomProjet = (id: string | null) => (id ? (projetNoms.get(id) ?? "Projet") : "Sans projet");
  const lignes = new Map<string, LigneNotif>();
  for (const n of notifs) {
    const parAnnonce = n.type === "candidature" && n.annonce_id;
    const cle = `${n.type}|${parAnnonce ? `a:${n.annonce_id}` : `p:${n.projet_id ?? "global"}`}`;
    const ligne =
      lignes.get(cle) ??
      ({
        cle,
        type: n.type,
        titre: "",
        annonceTitre: parAnnonce ? (annonceTitres.get(n.annonce_id!) ?? null) : null,
        lien: null,
        nbNonLus: 0,
        latestAt: null,
        items: [],
        aTrier: 0,
        projetId: n.projet_id,
        projetNom: nomProjet(n.projet_id),
      } satisfies LigneNotif);
    ligne.items.push(n);
    if (!n.lu_at) ligne.nbNonLus += 1;
    if (!ligne.latestAt || n.created_at > ligne.latestAt) ligne.latestAt = n.created_at;
    lignes.set(cle, ligne);
  }
  // Candidatures à trier : sur la ligne de leur annonce (créée si aucune notification récente).
  for (const a of aTrier) {
    const cle = `candidature|a:${a.annonce_id}`;
    const ligne =
      lignes.get(cle) ??
      ({
        cle,
        type: "candidature",
        titre: "",
        annonceTitre: a.annonce_titre,
        lien: null,
        nbNonLus: 0,
        latestAt: null,
        items: [],
        aTrier: 0,
        projetId: a.projet_id,
        projetNom: nomProjet(a.projet_id),
      } satisfies LigneNotif);
    ligne.aTrier = a.count;
    ligne.annonceTitre ??= a.annonce_titre;
    lignes.set(cle, ligne);
  }

  for (const l of lignes.values()) {
    l.items.sort((a, b) => b.created_at.localeCompare(a.created_at));
    const annonceId = l.type === "candidature" ? l.cle.split("|a:")[1] : null;
    if (l.items.length === 1 && l.type !== "candidature") {
      l.titre = l.items[0].titre;
      l.lien = l.items[0].lien;
    } else {
      l.titre = l.items.length > 0 ? titreLigne(l.type, l.items) : "";
      l.lien = annonceId
        ? `/candidatures?annonce_id=${annonceId}${l.aTrier > 0 ? "&onglet_id=a_trier" : ""}`
        : l.type === "casting"
          ? "/casting"
          : l.items.length === 1
            ? l.items[0].lien
            : null;
    }
  }

  const limiteAncien = debutHierParis(maintenant);
  const aFaire = new Map<string, BlocProjet>();
  const pourInfo = new Map<string, BlocProjet>();
  const ancien: LigneNotif[] = [];
  for (const l of lignes.values()) {
    const vieux = l.nbNonLus === 0 && l.aTrier === 0 && (!l.latestAt || l.latestAt < limiteAncien);
    if (vieux) {
      ancien.push(l);
      continue;
    }
    const partie = TYPES_A_FAIRE.includes(l.type) ? aFaire : pourInfo;
    const cleProjet = l.projetId ?? "global";
    const bloc = partie.get(cleProjet) ?? { projetId: l.projetId, projetNom: l.projetNom, lignes: [] };
    bloc.lignes.push(l);
    partie.set(cleProjet, bloc);
  }

  // Ce qui a du nouveau d'abord, puis le plus récent.
  const ordreLigne = (a: LigneNotif, b: LigneNotif) =>
    Number(b.nbNonLus > 0) - Number(a.nbNonLus > 0) || (b.latestAt ?? "").localeCompare(a.latestAt ?? "") || b.aTrier - a.aTrier;
  const ordreBloc = (a: BlocProjet, b: BlocProjet) => {
    const nouveau = (x: BlocProjet) => x.lignes.some((l) => l.nbNonLus > 0);
    const recent = (x: BlocProjet) => x.lignes.reduce((m, l) => ((l.latestAt ?? "") > m ? (l.latestAt ?? "") : m), "");
    return Number(nouveau(b)) - Number(nouveau(a)) || recent(b).localeCompare(recent(a)) || a.projetNom.localeCompare(b.projetNom, "fr");
  };
  const finir = (m: Map<string, BlocProjet>) =>
    Array.from(m.values())
      .map((b) => ({ ...b, lignes: b.lignes.sort(ordreLigne) }))
      .sort(ordreBloc);
  return { aFaire: finir(aFaire), pourInfo: finir(pourInfo), ancien: ancien.sort(ordreLigne) };
}

// « aujourd'hui 14h02 », « hier 18h30 », « lun. 8/12 » (heure de Paris).
export function libelleJour(iso: string, maintenant: Date): string {
  const jour = (d: Date) =>
    new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  const d = new Date(iso);
  const heure = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" })
    .format(d)
    .replace(":", "h");
  if (jour(d) === jour(maintenant)) return `aujourd'hui ${heure}`;
  if (jour(d) === jour(new Date(maintenant.getTime() - 24 * 3600 * 1000))) return `hier ${heure}`;
  const [, mois, j] = jour(d).split("-");
  const semaine = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", weekday: "short" }).format(d);
  return `${semaine} ${Number(j)}/${Number(mois)}`;
}

// « Traité » sur une ligne : ses notifications sortent du panneau. Une ligne d'annonce qui a encore des candidatures
// à trier reste (c'est un rappel, pas une notification) : elle s'enlève toute seule une fois le tri fait.
export function retirerTraitees(r: PanneauRange, ids: Set<string>): PanneauRange {
  const ligne = (l: LigneNotif): LigneNotif | null => {
    if (!l.items.some((n) => ids.has(n.id))) return l;
    const items = l.items.filter((n) => !ids.has(n.id));
    if (items.length === 0 && l.aTrier === 0) return null;
    return {
      ...l,
      items,
      nbNonLus: items.filter((n) => !n.lu_at).length,
      latestAt: items.reduce<string | null>((m, n) => (!m || n.created_at > m ? n.created_at : m), null),
      titre: items.length === 0 ? "" : l.titre,
    };
  };
  const lignes = (ls: LigneNotif[]) => ls.map(ligne).filter((l): l is LigneNotif => l !== null);
  const blocs = (bs: BlocProjet[]) => bs.map((b) => ({ ...b, lignes: lignes(b.lignes) })).filter((b) => b.lignes.length > 0);
  return { aFaire: blocs(r.aFaire), pourInfo: blocs(r.pourInfo), ancien: lignes(r.ancien) };
}
