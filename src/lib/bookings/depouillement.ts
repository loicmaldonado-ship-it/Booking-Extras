// Import d'un dépouillement (17/12/2026 — Loïc : « des outils à intégrer au site pour mettre des docs comme scénarios
// et dépouillement, et que ça fasse ce qu'on vient de faire »). Le PDF est lu dans le navigateur ; ce fichier, sans
// aucune dépendance, transforme son texte en journées de figuration (besoins par fonction) et en jours de tournage par
// rôle / silhouette, puis compare avec ce que le projet contient déjà. Rien ici n'écrit quoi que ce soit.
//
// Les dépouillements ne sortent jamais du même logiciel, mais se ressemblent : un jour = une ligne qui commence par
// une date ; dans chaque séquence, une liste « Rôles : », une liste « Silhouettes : », une liste « N Figurants : ».
// On ne s'appuie que sur ces repères-là.

// Un morceau de texte du PDF, avec sa position sur la page (origine en bas à gauche, comme pdf.js).
export type MorceauPdf = { x: number; y: number; t: string; h?: number };

export type LigneDepouillement = {
  cle: string;
  nom: string;
  numero: number | null;
  type: "role" | "silhouette";
  jours: string[];
  episodes: string[];
};

export type JourDepouillement = {
  date: string;
  // « Figurants : N » écrit sur la ligne du jour, quand le document le donne.
  totalAnnonce: number | null;
  besoins: { fonction: string; quantite: number }[];
};

export type Depouillement = {
  // Tous les jours lus, dans l'ordre (y compris ceux sans figuration).
  jours: JourDepouillement[];
  lignes: LigneDepouillement[];
  avertissements: string[];
};

const MOIS = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];

export function sansAccents(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/œ/g, "oe")
    .replace(/Œ/g, "OE")
    .toLowerCase();
}

function iso(a: number, m: number, j: number): string | null {
  if (m < 1 || m > 12 || j < 1 || j > 31) return null;
  const annee = a < 100 ? 2000 + a : a;
  const d = new Date(Date.UTC(annee, m - 1, j));
  if (d.getUTCMonth() !== m - 1) return null;
  return `${annee}-${String(m).padStart(2, "0")}-${String(j).padStart(2, "0")}`;
}

// La date d'une ligne de jour : le texte doit commencer par la date (éventuellement précédée du jour de la semaine).
// « Issu du PDT 4 - 15/12/26 » ou « date : 15/12/2026 » ne sont donc pas des jours de tournage.
// « JOUR 1 - MERCREDI 15 MAI 2024 - SUD » (dépouillement par jour, 19/12/2026) : le numéro du jour est sauté.
export function dateDeJour(texte: string): string | null {
  const t = sansAccents(texte.trim())
    .replace(/^jour\s+(?:\d{1,3}|x)\s*[-–—:]\s*/, "")
    .replace(/^(?:lun|mar|mer|jeu|ven|sam|dim)[a-z]*\.?,?\s+/, "")
    .replace(/^le\s+/, "");
  const chiffres = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?!\d)/);
  if (chiffres) return iso(Number(chiffres[3]), Number(chiffres[2]), Number(chiffres[1]));
  const lettres = t.match(/^(\d{1,2})(?:er)?\s+([a-z]+)\s+(\d{4})(?!\d)/);
  if (lettres && MOIS.includes(lettres[2])) return iso(Number(lettres[3]), MOIS.indexOf(lettres[2]) + 1, Number(lettres[1]));
  return null;
}

const PAS_DE_PLURIEL = new Set(["fils", "gars", "gens", "bus", "as", "bras", "corps", "pays", "dos"]);

function motAuSingulier(mot: string): string {
  if (mot.length <= 3 || mot === mot.toUpperCase() || PAS_DE_PLURIEL.has(mot.toLowerCase())) return mot;
  if (/ss$/i.test(mot)) return mot;
  return /s$/.test(mot) ? mot.slice(0, -1) : mot;
}

// « 3 × Badauds » → « Badaud » : le site nomme une fonction au singulier (c'est celle d'une personne). On ne touche
// qu'au premier mot, ou aux deux quand le nom n'en a que deux (« Hommes masqués »).
export function fonctionAuSingulier(nom: string): string {
  // « Paradis - Anges gardiens » : le décor avant le tiret reste tel quel (« Paris », « Paradis »), seule la fonction
  // passe au singulier.
  const decor = nom.match(/^(.+?\s[-–—]\s*)(\S.*)$/);
  if (decor) return decor[1] + fonctionAuSingulier(decor[2]);
  const mots = nom.trim().split(/\s+/);
  if (mots.length === 2) return mots.map(motAuSingulier).join(" ");
  return [motAuSingulier(mots[0]), ...mots.slice(1)].join(" ");
}

// Deux écritures d'une même fonction (« Journaliste » / « Journalistes », « Maquileuse » / « Maquilleuse ») ont la
// même clé. Le genre reste distinct (« Passant » / « Passante »).
export function cleFonction(nom: string): string {
  return sansAccents(nom)
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .map((m) => (m.length > 2 ? m.replace(/[sx]$/, "") : m).replace(/(.)\1+/g, "$1"))
    .join(" ");
}

// Même clé à l'accord près (« Femme migrant » / « Femme migrante ») : sert seulement à retrouver une fonction du
// projet quand la clé exacte ne donne rien.
const cleSouple = (cle: string) => cle.split(" ").map((m) => (m.length > 3 ? m.replace(/e$/, "") : m)).join(" ");

// Retrouve, parmi des fonctions déjà connues (clé → valeur), celle que le document écrit `cle` : d'abord la même,
// sinon la seule qui n'en diffère que par l'accord, à condition que le document ne la demande pas elle aussi.
function retrouver<T>(connues: Map<string, T>, cle: string, demandees: Set<string>): T | undefined {
  const exacte = connues.get(cle);
  if (exacte !== undefined) return exacte;
  const proches = [...connues.keys()].filter((k) => !demandees.has(k) && cleSouple(k) === cleSouple(cle));
  return proches.length === 1 ? connues.get(proches[0]) : undefined;
}

const cleNom = (nom: string) => sansAccents(nom).replace(/[^a-z0-9]+/g, " ").trim();

type Bloc = {
  type: "roles" | "sil" | "fig";
  page: number;
  x: number;
  y: number;
  date: string;
  episode: string | null;
  annonce: number | null;
  lignes: string[];
  // Section « DOUBLURE CONDUITE COMÉDIENS » : nom donné aux lignes qui ne disent pas « doublure » (« 2x qui ? »).
  doublure?: string;
};

// Nom sans le « ? » de fin (« Doublure pilote ? ») : la question reste au document, pas dans le nom de la fonction.
const sansQuestion = (nom: string) => nom.replace(/\s*\?+\s*$/, "").trim();

function elementFigurant(texte: string): { quantite: number | null; nom: string } | null {
  const t = texte.trim().replace(/[.;,]$/, "");
  if (!t) return null;
  // « ??x Italie - Touristes bus » : nombre pas encore connu.
  const inconnu = t.match(/^\?+\s*[x×*]\s*(.+)$/i);
  if (inconnu) return { quantite: null, nom: inconnu[1].trim() };
  const fois = t.match(/^(\d{1,4})\s*[x×*]\s*(.+)$/i);
  if (fois) return { quantite: Number(fois[1]), nom: fois[2].trim() };
  const espace = t.match(/^(\d{1,4})\s+(\D.*)$/);
  if (espace) return { quantite: Number(espace[1]), nom: espace[2].trim() };
  return { quantite: 1, nom: t };
}

// Lit le texte d'un dépouillement. `episodes` : les titres connus (« Le Migrant », « La Boucle »…) ; une ligne
// « *** LE MIGRANT *** » fait alors entrer dans cet épisode, ce qui aide à ne pas confondre deux « Habitué ».
export function lireDepouillement(pages: MorceauPdf[][], options: { episodes?: string[] } = {}): Depouillement {
  const episodesConnus = new Map((options.episodes ?? []).map((e) => [cleNom(e), e]));
  const jours = new Map<string, { totalAnnonce: number | null }>();
  const blocs: Bloc[] = [];
  let date: string | null = null;
  let episode: string | null = null;

  pages.forEach((morceauxBruts, page) => {
    // Les listes ouvertes sur cette page, par colonne.
    let ouverts: Bloc[] = [];
    // Dans l'ordre de la page (de haut en bas, puis de gauche à droite) : certains logiciels écrivent les bandeaux
    // « JOUR 1 - … » après le reste dans le fichier.
    const morceaux = [...morceauxBruts].sort((a, b) => (Math.abs(a.y - b.y) > 0.5 ? b.y - a.y : a.x - b.x));
    for (const m of morceaux) {
      const texte = m.t.replace(/\s+/g, " ").trim();
      if (!texte) continue;

      const jour = dateDeJour(texte);
      if (jour) {
        date = jour;
        if (!jours.has(jour)) jours.set(jour, { totalAnnonce: null });
        ouverts = [];
        const total = texte.match(/figurants?\s*:\s*(\d{1,4})\s*$/i);
        if (total) jours.get(jour)!.totalAnnonce = Number(total[1]);
        continue;
      }
      if (!date) continue;

      const totalDuJour = texte.match(/^(?:total\s+)?figur(?:ant(?:·?e)?s?|ation)\s*:\s*(\d{1,4})$/i);
      if (totalDuJour) {
        jours.get(date)!.totalAnnonce = Number(totalDuJour[1]);
        continue;
      }

      const titre = texte.match(/^\*+\s*(.+?)\s*\*+$/);
      if (titre) {
        const connu = episodesConnus.get(cleNom(titre[1]));
        if (connu) episode = connu;
        continue;
      }

      const ouvrir = (type: Bloc["type"], annonce: number | null, reste: string) => {
        const bloc: Bloc = { type, page, x: m.x, y: m.y, date: date!, episode, annonce, lignes: reste ? [reste] : [] };
        ouverts = ouverts.filter((b) => Math.abs(b.x - m.x) > 2);
        ouverts.push(bloc);
        blocs.push(bloc);
      };
      const roles = texte.match(/^r[oô]les?\s*:\s*(.*)$/i);
      if (roles) {
        ouvrir("roles", null, roles[1]);
        continue;
      }
      const silhouettes = texte.match(/^silhouettes?\s*:\s*(.*)$/i);
      if (silhouettes) {
        ouvrir("sil", null, silhouettes[1]);
        continue;
      }
      const figurants = texte.match(/^(?:(\d{1,4})\s+)?figur(?:ant(?:·?e)?s?|ation)\s*:\s*(.*)$/i);
      if (figurants) {
        ouvrir("fig", figurants[1] ? Number(figurants[1]) : null, figurants[2]);
        continue;
      }
      // Titres de section seuls sur leur ligne, sans « : » (« FIGURATION », « SILHOUETTES », « DOUBLURES »).
      if (/^figur(?:ant(?:·?e)?s?|ation)$/i.test(texte)) {
        ouvrir("fig", null, "");
        continue;
      }
      if (/^silhouettes?$/i.test(texte)) {
        ouvrir("sil", null, "");
        continue;
      }
      const doublures = texte.match(/^doublures?\b\s*:?\s*(.*)$/i);
      if (doublures) {
        const reste = sansQuestion(doublures[1].replace(/\btbc\b/gi, "")).replace(/\s+/g, " ").trim();
        ouvrir("fig", null, "");
        blocs[blocs.length - 1].doublure = reste ? `Doublure ${reste.toLowerCase()}` : "Doublure";
        continue;
      }

      // Suite d'une liste : même colonne, juste en dessous.
      const hauteur = m.h && m.h > 0 ? m.h : 8;
      const bloc = ouverts.find((b) => Math.abs(b.x - m.x) <= 2 && b.y - m.y > 0 && b.y - m.y <= hauteur * 2.5);
      if (bloc) {
        bloc.lignes.push(texte);
        bloc.y = m.y;
      }
    }
  });

  const avertissements: string[] = [];
  // Par jour : fonction (clé) → quantité la plus haute demandée dans une séquence, et la façon de l'écrire.
  const besoins = new Map<string, Map<string, { quantite: number; nom: string }>>();
  const lignes = new Map<string, { type: "role" | "silhouette"; numero: number | null; noms: Map<string, number>; jours: Set<string>; episodes: Set<string> }>();

  const noterLigne = (cle: string, type: "role" | "silhouette", numero: number | null, nom: string, b: Bloc) => {
    const l = lignes.get(cle) ?? { type, numero, noms: new Map(), jours: new Set(), episodes: new Set() };
    l.noms.set(nom, (l.noms.get(nom) ?? 0) + 1);
    l.jours.add(b.date);
    if (b.episode) l.episodes.add(b.episode);
    lignes.set(cle, l);
  };

  for (const b of blocs) {
    if (b.type === "fig") {
      const dansLaSequence = new Map<string, { quantite: number; nom: string }>();
      for (const ligne of b.lignes.flatMap((l) => (b.lignes.length === 1 ? l.split(/\s*[,;]\s*/) : [l]))) {
        const lu = elementFigurant(ligne);
        if (!lu) continue;
        let nom = sansQuestion(lu.nom);
        if (b.doublure && !/doubl/i.test(nom)) nom = b.doublure;
        if (!nom) continue;
        if (lu.quantite === null) {
          avertissements.push(`Le ${formatJour(b.date)}, « ${nom} » n'a pas encore de nombre : ligne laissée de côté.`);
          continue;
        }
        if (lu.quantite <= 0) continue;
        const e = { quantite: lu.quantite, nom };
        const cle = cleFonction(e.nom);
        if (!cle) continue;
        const deja = dansLaSequence.get(cle);
        dansLaSequence.set(cle, { quantite: (deja?.quantite ?? 0) + e.quantite, nom: deja?.nom ?? e.nom });
      }
      const somme = [...dansLaSequence.values()].reduce((s, e) => s + e.quantite, 0);
      if (b.annonce !== null && b.annonce !== somme) {
        avertissements.push(`Le ${formatJour(b.date)}, une séquence annonce ${b.annonce} figurant·es mais sa liste en compte ${somme}.`);
      }
      const duJour = besoins.get(b.date) ?? new Map();
      for (const [cle, e] of dansLaSequence) {
        const deja = duJour.get(cle);
        duJour.set(cle, { quantite: Math.max(deja?.quantite ?? 0, e.quantite), nom: deja && deja.nom.length <= e.nom.length ? deja.nom : e.nom });
      }
      besoins.set(b.date, duJour);
    } else if (b.type === "sil") {
      for (const ligne of b.lignes) {
        // « 2x SLM - Ange sécu » : le nombre n'est pas une silhouette à part, seul le nom compte pour le Casting.
        const nom = sansQuestion(ligne.replace(/[,;]$/, "").replace(/^\d{1,3}\s*[x×*]\s*/i, "").trim());
        if (nom) noterLigne(`s:${cleNom(nom)}`, "silhouette", null, nom, b);
      }
    } else {
      const texte = b.lignes.join(" ").replace(/\s+/g, " ").trim();
      if (!texte) continue;
      const numerotes = /^\d+\s*-\s/.test(texte);
      const parts = numerotes ? texte.split(/\s*,\s*(?=\d+\s*-\s)/) : texte.split(/\s*,\s*/);
      for (const part of parts) {
        const n = part.match(/^(\d+)\s*-\s*(.+)$/);
        const nom = (n ? n[2] : part).replace(/[\s,]+$/, "").trim();
        if (!nom) continue;
        if (n) noterLigne(`r:${Number(n[1])}`, "role", Number(n[1]), nom, b);
        else noterLigne(`r:${cleNom(nom)}`, "role", null, nom, b);
      }
    }
  }

  // Une fonction s'écrit d'une seule façon dans tout le projet : au singulier, et la plus courte des écritures du
  // document (« Voiture avec chauffeur » plutôt que « Voiture avec chauffeurs »).
  const ecritures = new Map<string, string>();
  for (const duJour of besoins.values()) {
    for (const [cle, e] of duJour) {
      const nom = fonctionAuSingulier(e.nom);
      const deja = ecritures.get(cle);
      if (!deja || nom.length < deja.length) ecritures.set(cle, nom);
    }
  }

  return {
    jours: [...jours.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([d, j]) => ({
        date: d,
        totalAnnonce: j.totalAnnonce,
        besoins: [...(besoins.get(d)?.entries() ?? [])].map(([cle, e]) => ({ fonction: ecritures.get(cle) ?? fonctionAuSingulier(e.nom), quantite: e.quantite })),
      })),
    lignes: [...lignes.entries()]
      .map(([cle, l]) => ({
        cle,
        type: l.type,
        numero: l.numero,
        // L'écriture la plus fréquente (un nom coupé sur deux lignes ne l'emporte pas).
        nom: [...l.noms.entries()].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0][0],
        jours: [...l.jours].sort(),
        episodes: [...l.episodes],
      }))
      .sort((a, b) => (a.type === b.type ? (a.numero ?? 1e9) - (b.numero ?? 1e9) || a.nom.localeCompare(b.nom, "fr") : a.type === "role" ? -1 : 1)),
    avertissements,
  };
}

function formatJour(date: string): string {
  return `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`;
}

// ───────────────────────── Comparaison avec le projet ─────────────────────────

export type EtatProjet = {
  // profils : personnes déjà dans la journée (bookings non annulés).
  journees: { date: string; total_requis: number | null; besoins: { fonction: string; quantite: number }[]; profils?: number }[];
  fonctions: string[];
  roles: { id: string; nom: string; categorie: string | null; date_tournage: string | null; date_tournage_fin: string | null }[];
};

export type BesoinPlan = { fonction: string; quantite: number; avant: number | null };

export type JourneePlan = {
  date: string;
  total: number;
  totalAnnonce: number | null;
  etat: "nouvelle" | "identique" | "changee";
  besoins: BesoinPlan[];
  // Besoins du site que le document ne demande plus : laissés en place (des profils y sont peut-être déjà bookés).
  disparus: { fonction: string; quantite: number }[];
  // Personnes déjà dans la journée : l'import ne les déplace pas.
  profils: number;
  // La journée a sans doute changé de date : ses besoins actuels sont exactement ceux que le document prévoit ce jour-là.
  deplaceeVers: string | null;
};

export type Candidat = {
  cle: string;
  libelle: string;
  type: "role" | "silhouette";
  jours: string[];
  episodes: string[];
};

export type RolePlan = {
  id: string;
  nom: string;
  categorie: string | null;
  avant: { debut: string | null; fin: string | null };
  // La ligne du document proposée (clé d'un candidat), ou null.
  propose: string | null;
  sur: boolean;
};

export type PlanImport = {
  journees: JourneePlan[];
  // Journées du site qui ont des besoins, situées dans la période du document, mais où il ne prévoit plus de figuration.
  journeesAbsentes: string[];
  candidats: Candidat[];
  roles: RolePlan[];
};

const MOTS_VIDES = new Set(["de", "du", "des", "la", "le", "les", "l", "d", "a", "au", "aux", "en", "et", "un", "une", "qui", "sur", "seq"]);

function jetons(texte: string): string[] {
  return sansAccents(texte)
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter((m) => m && !MOTS_VIDES.has(m))
    .map((m) => (m.length > 3 ? m.replace(/[sx]$/, "") : m));
}

// 1 = même mot ; 0,8 = même mot à l'accord près (« passante » / « passant ») ou début commun (« sécurité » / « sécu »).
function proximite(a: string, b: string): number {
  if (a === b) return 1;
  if (/^\d+$/.test(a) || /^\d+$/.test(b)) return 0;
  const [court, long] = a.length <= b.length ? [a, b] : [b, a];
  if (court.length >= 4 && long.startsWith(court)) return 0.8;
  const racine = (m: string) => (m.length > 3 ? m.replace(/e+$/, "") : m);
  return racine(a) === racine(b) ? 0.8 : 0;
}

function ressemblance(site: string[], doc: string[]): number {
  if (site.length === 0 || doc.length === 0) return 0;
  let commun = 0;
  let motsCommuns = 0;
  const pris = new Set<number>();
  for (const s of site) {
    let meilleur = 0;
    let ou = -1;
    doc.forEach((d, i) => {
      if (pris.has(i)) return;
      const p = proximite(s, d);
      if (p > meilleur) {
        meilleur = p;
        ou = i;
      }
    });
    if (ou >= 0) {
      pris.add(ou);
      commun += meilleur;
      if (!/^\d+$/.test(s)) motsCommuns++;
    }
  }
  // « Enfant 1 » et « Invité 1 » n'ont que le numéro en commun : ce n'est pas une piste.
  if (motsCommuns === 0) return 0;
  const precision = commun / doc.length;
  const rappel = commun / site.length;
  return precision + rappel === 0 ? 0 : (2 * precision * rappel) / (precision + rappel);
}

// « Le Migrant · Invités chaîne info (3) » → épisode « Le Migrant », nom « Invités chaîne info », plusieurs personnes.
export function decouperNomSite(nom: string): { episode: string | null; coeur: string; parentheses: string; plusieurs: boolean } {
  const point = nom.indexOf(" · ");
  const episode = point > 0 ? nom.slice(0, point).trim() : null;
  const reste = (point > 0 ? nom.slice(point + 3) : nom).replace(/\bSEQ\.?\s*\d+\w*/gi, " ");
  const parentheses = [...reste.matchAll(/\(([^)]*)\)/g)].map((m) => m[1]).join(" ");
  return {
    episode,
    coeur: reste.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim(),
    parentheses: parentheses.replace(/\d+/g, " "),
    plusieurs: /\(\s*\d/.test(reste),
  };
}

export function episodesDuProjet(noms: string[]): string[] {
  return [...new Set(noms.map((n) => decouperNomSite(n).episode).filter((e): e is string => !!e))];
}

function candidatsDe(lignes: LigneDepouillement[]): Candidat[] {
  const seuls: Candidat[] = lignes.map((l) => ({
    cle: l.cle,
    libelle: l.numero !== null ? `${l.numero} · ${l.nom}` : l.nom,
    type: l.type,
    jours: l.jours,
    episodes: l.episodes,
  }));
  // « INVITÉ 1 », « INVITÉ 2 », « INVITÉ 3 » : aussi proposés ensemble, pour une fiche du site qui les réunit.
  const groupes = new Map<string, LigneDepouillement[]>();
  for (const l of lignes) {
    const base = l.nom.match(/^(.*\S)\s+\d+$/);
    if (!base) continue;
    const cle = `g:${l.type}:${cleNom(base[1])}`;
    groupes.set(cle, [...(groupes.get(cle) ?? []), l]);
  }
  const ensemble: Candidat[] = [...groupes.entries()]
    .filter(([, g]) => g.length > 1)
    .map(([cle, g]) => ({
      cle,
      libelle: `${g[0].nom.replace(/\s+\d+$/, "")} (les ${g.length})`,
      type: g[0].type,
      jours: [...new Set(g.flatMap((l) => l.jours))].sort(),
      episodes: [...new Set(g.flatMap((l) => l.episodes))],
    }));
  return [...seuls, ...ensemble];
}

const SEUIL_SUR = 0.8;
const SEUIL_PROPOSE = 0.45;

export function periode(jours: string[]): { debut: string | null; fin: string | null } {
  if (jours.length === 0) return { debut: null, fin: null };
  const tries = [...jours].sort();
  const fin = tries[tries.length - 1];
  return { debut: tries[0], fin: fin === tries[0] ? null : fin };
}

export function preparerImport(dep: Depouillement, etat: EtatProjet): PlanImport {
  // 1. Journées de figuration
  const ecriture = new Map(etat.fonctions.map((f) => [cleFonction(f), f]));
  const parDate = new Map(etat.journees.map((j) => [j.date, j]));
  const journees: JourneePlan[] = [];
  for (const jour of dep.jours) {
    if (jour.besoins.length === 0) continue;
    const site = parDate.get(jour.date);
    const avant = new Map((site?.besoins ?? []).map((b) => [cleFonction(b.fonction), b]));
    const demandees = new Set(jour.besoins.map((b) => cleFonction(b.fonction)));
    const retrouves = new Set<string>();
    const besoins: BesoinPlan[] = jour.besoins.map((b) => {
      const cle = cleFonction(b.fonction);
      const existant = retrouver(avant, cle, demandees);
      if (existant) retrouves.add(cleFonction(existant.fonction));
      return { fonction: existant?.fonction ?? retrouver(ecriture, cle, demandees) ?? b.fonction, quantite: b.quantite, avant: existant ? existant.quantite : null };
    });
    const disparus = (site?.besoins ?? []).filter((b) => !retrouves.has(cleFonction(b.fonction))).map((b) => ({ fonction: b.fonction, quantite: b.quantite }));
    const total = besoins.reduce((s, b) => s + b.quantite, 0);
    const pareil = besoins.every((b) => b.avant === b.quantite) && disparus.length === 0 && site?.total_requis === total;
    journees.push({
      date: jour.date,
      total,
      totalAnnonce: jour.totalAnnonce,
      etat: !site || (site.besoins.length === 0 && site.total_requis === null) ? "nouvelle" : pareil ? "identique" : "changee",
      besoins,
      disparus,
      profils: site?.profils ?? 0,
      deplaceeVers: null,
    });
  }
  // Journées inversées ou déplacées dans le nouveau plan de travail : on le dit, parce que changer les besoins ne
  // déplace pas les personnes déjà bookées.
  const signature = (b: { fonction: string; quantite: number }[]) => b.map((x) => `${x.quantite}×${cleFonction(x.fonction)}`).sort().join("|");
  const duDocument = new Map(dep.jours.filter((j) => j.besoins.length > 0).map((j) => [j.date, signature(j.besoins)]));
  for (const j of journees) {
    const site = parDate.get(j.date);
    if (j.etat !== "changee" || !site || site.besoins.length === 0) continue;
    const actuelle = signature(site.besoins);
    const ailleurs = [...duDocument.entries()].filter(([d, sig]) => d !== j.date && sig === actuelle).map(([d]) => d);
    if (ailleurs.length === 1) j.deplaceeVers = ailleurs[0];
  }
  const debut = dep.jours[0]?.date;
  const fin = dep.jours[dep.jours.length - 1]?.date;
  const prevues = new Set(journees.map((j) => j.date));
  const journeesAbsentes = etat.journees
    .filter((j) => j.besoins.length > 0 && !prevues.has(j.date) && debut !== undefined && fin !== undefined && j.date >= debut && j.date <= fin)
    .map((j) => j.date)
    .sort();

  // 2. Dates de tournage des fiches du Casting
  const candidats = candidatsDe(dep.lignes);
  const jetonsCandidat = new Map(candidats.map((c) => [c.cle, jetons(c.libelle.replace(/^\d+ · /, "").replace(/\(les \d+\)$/, ""))]));
  const notes: { role: number; cle: string; note: number }[] = [];
  etat.roles.forEach((r, i) => {
    const nom = decouperNomSite(r.nom);
    const coeur = jetons(nom.coeur);
    const complet = [...coeur, ...jetons(nom.parentheses)];
    for (const c of candidats) {
      const doc = jetonsCandidat.get(c.cle)!;
      let note = Math.max(ressemblance(coeur, doc), ressemblance(complet, doc));
      if (note === 0) continue;
      if (nom.episode && c.episodes.length > 0) note *= c.episodes.some((e) => cleNom(e) === cleNom(nom.episode!)) ? 1.15 : 0.5;
      // Une fiche « (3) » réunit plusieurs personnes : l'ensemble passe devant chacune d'elles, et inversement.
      const estGroupe = c.cle.startsWith("g:");
      if (estGroupe !== nom.plusieurs) note *= 0.85;
      // Une silhouette du site ne se date pas d'après un rôle du document quand une silhouette convient autant.
      if (r.categorie === "silhouette" && c.type === "silhouette") note *= 1.05;
      notes.push({ role: i, cle: c.cle, note: Math.min(note, 1) });
    }
  });
  notes.sort((a, b) => b.note - a.note);
  const attribue = new Map<number, { cle: string; sur: boolean }>();
  const pris = new Set<string>();
  for (const n of notes) {
    if (n.note < SEUIL_SUR) break;
    if (attribue.has(n.role) || pris.has(n.cle)) continue;
    attribue.set(n.role, { cle: n.cle, sur: true });
    pris.add(n.cle);
  }
  for (const n of notes) {
    if (n.note < SEUIL_PROPOSE) break;
    if (attribue.has(n.role) || pris.has(n.cle)) continue;
    attribue.set(n.role, { cle: n.cle, sur: false });
  }
  const roles: RolePlan[] = etat.roles.map((r, i) => ({
    id: r.id,
    nom: r.nom,
    categorie: r.categorie,
    avant: { debut: r.date_tournage, fin: r.date_tournage_fin && r.date_tournage_fin !== r.date_tournage ? r.date_tournage_fin : null },
    propose: attribue.get(i)?.cle ?? null,
    sur: attribue.get(i)?.sur ?? false,
  }));

  return { journees, journeesAbsentes, candidats, roles };
}
