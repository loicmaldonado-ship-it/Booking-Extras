// Import d'un dépouillement (17/12/2026 — Loïc : « des outils à intégrer au site pour mettre des docs comme scénarios
// et dépouillement, et que ça fasse ce qu'on vient de faire »). Le PDF est lu dans le navigateur ; ce fichier, sans
// aucune dépendance, transforme son texte en journées de figuration (besoins par fonction) et en jours de tournage par
// rôle / silhouette, puis compare avec ce que le projet contient déjà. Rien ici n'écrit quoi que ce soit.
//
// Les dépouillements ne sortent jamais du même logiciel, mais se ressemblent : un jour = une ligne qui commence par
// une date ; dans chaque séquence, une liste « Rôles : », une liste « Silhouettes : », une liste « N Figurants : ».
// On ne s'appuie que sur ces repères-là.

// Un morceau de texte du PDF, avec sa position sur la page (origine en bas à gauche, comme pdf.js).
// w : largeur, quand pdf.js la donne (sert à recoller les lettres accentuées écrites à part : « R | ô | les »).
export type MorceauPdf = { x: number; y: number; t: string; h?: number; w?: number };

// « Doublure GABRIEL » → « Doublure Gabriel » : un nom écrit tout en capitales reprend une écriture normale.
function nomPropre(mot: string): string {
  if (mot.length < 2 || mot !== mot.toUpperCase() || mot === mot.toLowerCase()) return mot;
  return mot.toLowerCase().replace(/(^|[-'’])(\p{L})/gu, (_, sep: string, l: string) => sep + l.toUpperCase());
}

// Le nom d'une doublure, écrit de la même façon partout (fiche du Casting et besoin de la journée) :
// « Doublure JULES ? » → « Doublure Jules », « JULES - Doublure pieds » → « Doublure Jules (pieds) ».
export function nomDoublure(texte: string): string | null {
  // « Doublue LUCIE » : le mot « doublure » mal tapé reste une doublure.
  const t = sansQuestion(texte.replace(/[,;.]+$/, "").replace(/\btbc\b/gi, "").replace(/\s+/g, " ").trim()).replace(/\bdoubl\p{L}*/giu, "Doublure");
  if (!t) return null;
  const inverse = t.match(/^(.+?)\s*[-–—]\s*doublure\b\s*(.*)$/i);
  const brut = inverse ? (inverse[2] ? `Doublure ${inverse[1]} (${inverse[2]})` : `Doublure ${inverse[1]}`) : /^doublure\b/i.test(t) ? t : `Doublure ${t}`;
  return brut
    .split(" ")
    .map((m, i) => (i === 0 ? "Doublure" : nomPropre(m)))
    .join(" ");
}

// Doublure cascade : faite par les cascadeurs, pas par le casting — jamais reprise.
const estCascade = (nom: string) => /^doubl\p{L}*\b.*\bcascad/iu.test(nom);

// Recolle les morceaux d'une même ligne qui se touchent (« D » « é » « pouillement ») ; un petit blanc = une espace.
function recoller(morceaux: MorceauPdf[]): MorceauPdf[] {
  const tries = [...morceaux].sort((a, b) => (Math.abs(a.y - b.y) > 0.5 ? b.y - a.y : a.x - b.x));
  const sortie: MorceauPdf[] = [];
  for (const m of tries) {
    const prec = sortie[sortie.length - 1];
    const h = m.h && m.h > 0 ? m.h : 8;
    if (prec && prec.w !== undefined && m.w !== undefined && Math.abs(prec.y - m.y) <= 0.5) {
      const blanc = m.x - (prec.x + prec.w);
      if (blanc > -1 && blanc <= h * 0.35) {
        sortie[sortie.length - 1] = { ...prec, t: prec.t + (blanc > h * 0.12 ? " " : "") + m.t, w: m.x + m.w - prec.x };
        continue;
      }
    }
    sortie.push({ ...m });
  }
  return sortie;
}

export type LigneDepouillement = {
  cle: string;
  nom: string;
  numero: number | null;
  type: "role" | "silhouette" | "doublure";
  jours: string[];
  episodes: string[];
  // Au moins une séquence de la ligne est hors des épisodes connus du projet.
  horsEpisode?: boolean;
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
    // « 1er jour de tournage: lun. 15/02/2027 - Pages: 4 » et « Jour Off: sam. 20/02/2027 » (HG, PDT 4 du 18/12).
    .replace(/^(?:\d{1,3}\s*(?:er|re|e|eme|°)?\s+jour\s+de\s+tournage|jour\s+off)\s*:\s*/, "")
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
  // « Doublure Jules » : le nom d'une personne ne passe pas au singulier.
  if (/^doublure\b/i.test(nom.trim())) return nom.trim();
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
  type: "roles" | "sil" | "fig" | "dbl";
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
  // Tableau « Extra's breakdown » (colonnes DATE, SI, FE, EXTRA, DESCRIPTION) : lu à part.
  const colonnes = colonnesTableau(pages);
  if (colonnes) return lireTableau(pages, colonnes);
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
    const morceaux = recoller(morceauxBruts);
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
      // « EPISODE – LE MIGRANT » : un épisode que le projet ne connaît pas fait sortir du précédent.
      const titreEpisode = texte.match(/^[ée]pisode\s*[-–—:]\s*(.+)$/i);
      if (titreEpisode) {
        episode = episodesConnus.get(cleNom(titreEpisode[1])) ?? null;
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
      const silhouettes = texte.match(/^(?:\d{1,3}\s+)?silhouettes?\s*:\s*(.*)$/i);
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
      // « Doublures: Doublure GABRIEL, » : liste des doublures de la séquence (fiches du Casting + besoins du jour).
      const listeDoublures = texte.match(/^doublures?\s*:\s*(.*)$/i);
      if (listeDoublures) {
        ouvrir("dbl", null, listeDoublures[1]);
        continue;
      }
      // « DOUBLURE CONDUITE COMÉDIENS » : titre de section en capitales, suivi de lignes « 2x … ».
      const doublures = texte === texte.toUpperCase() ? texte.match(/^doublures?\b\s*(.*)$/i) : null;
      if (doublures) {
        const reste = sansQuestion(doublures[1].replace(/\btbc\b/gi, "")).replace(/\s+/g, " ").trim();
        ouvrir("fig", null, "");
        blocs[blocs.length - 1].doublure = reste ? `Doublure ${reste.toLowerCase()}` : "Doublure";
        continue;
      }

      // Une autre rubrique (« Costumes: … », « Accessoires: … ») ferme la liste de sa colonne.
      if (/^[\p{L}' ]{3,30}\s*:/u.test(texte)) {
        ouverts = ouverts.filter((b) => Math.abs(b.x - m.x) > 2);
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
  const lignes = new Map<string, { type: "role" | "silhouette" | "doublure"; numero: number | null; noms: Map<string, number>; jours: Set<string>; episodes: Set<string>; horsEpisode: boolean }>();

  const noterLigne = (cle: string, type: "role" | "silhouette" | "doublure", numero: number | null, nom: string, b: Bloc) => {
    const l = lignes.get(cle) ?? { type, numero, noms: new Map(), jours: new Set(), episodes: new Set(), horsEpisode: false };
    if (!b.episode) l.horsEpisode = true;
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
        if (estCascade(nom)) continue;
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
        // Une doublure nommée (« 1x Doublure Cupidon ») a aussi sa fiche au Casting.
        const doublure = /^doublure\b/i.test(nom) ? nomDoublure(nom) : null;
        if (doublure) noterLigne(`d:${cleNom(doublure)}`, "doublure", null, doublure, b);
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
    } else if (b.type === "dbl") {
      // Une doublure = une personne, toute la journée : un besoin de 1 pour la journée, et une fiche au Casting.
      const duJour = besoins.get(b.date) ?? new Map();
      for (const part of b.lignes.join(" ").split(/\s*,\s*/)) {
        const nom = nomDoublure(part);
        // 20/12/2026 — Loïc : « vire les doublures cascade, c'est pas nous ça » (les cascadeurs ne passent pas par le casting).
        if (!nom || estCascade(nom)) continue;
        noterLigne(`d:${cleNom(nom)}`, "doublure", null, nom, b);
        const cle = cleFonction(nom);
        // « Doublure enfants Lucas et Chloé » : deux personnes.
        if (cle && !duJour.has(cle)) duJour.set(cle, { quantite: 1 + (nom.match(/\set\s/g)?.length ?? 0), nom });
      }
      besoins.set(b.date, duJour);
    } else if (b.type === "sil") {
      // Une silhouette par ligne, ou séparées par des virgules sur plusieurs lignes (« MÈRE DE FAMILLE / NOIRE , PÈRE… »).
      const parVirgules = b.lignes.some((l) => /,\s*\S/.test(l) || /,\s*$/.test(l));
      for (const ligne of parVirgules ? b.lignes.join(" ").split(/\s*,\s*/) : b.lignes) {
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

  // Même doublure écrite de deux façons (« Doublure Suzanne » / « Doublure Susanne ») : une seule fiche et un seul
  // besoin, sous l'écriture la plus présente.
  const doublures = [...lignes.entries()].filter(([, l]) => l.type === "doublure");
  const plusFrequent = (noms: Map<string, number>) => [...noms.entries()].sort((a, b) => b[1] - a[1])[0][0];
  for (const [cleA, a] of doublures) {
    for (const [cleB, b] of doublures) {
      if (cleA >= cleB || !lignes.has(cleA) || !lignes.has(cleB) || cleA.length < 12 || !unCaractereDePres(cleA, cleB)) continue;
      const [garde, part, clePart] = a.jours.size >= b.jours.size ? [a, b, cleB] : [b, a, cleA];
      for (const [nom, n] of part.noms) garde.noms.set(nom, (garde.noms.get(nom) ?? 0) + n);
      part.jours.forEach((j) => garde.jours.add(j));
      part.episodes.forEach((e) => garde.episodes.add(e));
      garde.horsEpisode ||= part.horsEpisode;
      lignes.delete(clePart);
      const nomGarde = plusFrequent(garde.noms);
      for (const duJour of besoins.values()) {
        for (const nom of part.noms.keys()) {
          const ancien = duJour.get(cleFonction(nom));
          if (!ancien) continue;
          duJour.delete(cleFonction(nom));
          const deja = duJour.get(cleFonction(nomGarde));
          duJour.set(cleFonction(nomGarde), { quantite: Math.max(deja?.quantite ?? 0, ancien.quantite), nom: nomGarde });
        }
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
        ...(l.horsEpisode ? { horsEpisode: true } : {}),
      }))
      .sort((a, b) => {
        const rang = { role: 0, silhouette: 1, doublure: 2 } as const;
        return rang[a.type] - rang[b.type] || (a.numero ?? 1e9) - (b.numero ?? 1e9) || a.nom.localeCompare(b.nom, "fr");
      }),
    avertissements,
  };
}

// ───────────── Tableau « Extra's breakdown » (THE LAND, 19/12/2026) ─────────────
// Une ligne par scène : jour et date (« 18-févr », sans l'année), puis trois colonnes de nombres — SI (stand-ins,
// doublures), FE (featured extras, silhouettes), EXTRA (figuration) — et la DESCRIPTION de chacun
// (« 18 x Parisian Passers by, 2 x Parisians on Bicycle »). Entre crochets : des personnes déjà là dans une scène
// précédente du jour (« [5 x Café patrons] »), qui ne comptent pas une deuxième fois.

type Colonnes = { date: number; si: number; fe: number; extra: number; description: number };

const MOIS_COURTS: Record<string, number> = {
  janv: 1, jan: 1, janvier: 1, january: 1, fevr: 2, fev: 2, feb: 2, fevrier: 2, february: 2, mars: 3, mar: 3, march: 3,
  avr: 4, apr: 4, avril: 4, april: 4, mai: 5, may: 5, juin: 6, jun: 6, june: 6, juil: 7, jul: 7, juillet: 7, july: 7,
  aout: 8, aug: 8, august: 8, sept: 9, sep: 9, septembre: 9, september: 9, oct: 10, octobre: 10, october: 10,
  nov: 11, novembre: 11, november: 11, dec: 12, decembre: 12, december: 12,
};

function colonnesTableau(pages: MorceauPdf[][]): Colonnes | null {
  const premiere = pages[0] ?? [];
  const entete = (mot: string) => premiere.find((m) => m.t.trim().toUpperCase() === mot);
  const [date, si, fe, extra] = ["DATE", "SI", "FE", "EXTRA"].map(entete);
  if (!date || !si || !fe || !extra || !entete("DESCRIPTION")) return null;
  // La description commence là où commencent les textes juste à droite de la colonne EXTRA (son titre est centré).
  const aDroite = premiere.filter((m) => m.x > extra.x + 12 && m.y < extra.y - 2 && /[a-z]/i.test(m.t)).map((m) => m.x);
  if (!aDroite.length) return null;
  return { date: date.x, si: si.x, fe: fe.x, extra: extra.x, description: Math.min(...aDroite) };
}

function lireTableau(pages: MorceauPdf[][], col: Colonnes): Depouillement {
  const avertissements: string[] = [];
  // L'année : celle de la date du document (« 30/01/2026 11:31 ») ; un mois plus tôt dans l'année = l'année suivante.
  const dateDoc = pages.flat().map((m) => m.t.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/)).find(Boolean);
  const anneeDoc = dateDoc ? Number(dateDoc[3]) : new Date().getFullYear();
  const moisDoc = dateDoc ? Number(dateDoc[2]) : 1;
  const dateCourte = (t: string): string | null => {
    const d = sansAccents(t.trim()).match(/^(\d{1,2})[-\s.]([a-z]+)\.?$/);
    const mois = d ? MOIS_COURTS[d[2]] : undefined;
    if (!d || !mois) return null;
    return iso(mois < moisDoc - 1 ? anneeDoc + 1 : anneeDoc, mois, Number(d[1]));
  };
  const categorie = (x: number): "si" | "fe" | "extra" => (x < (col.si + col.fe) / 2 + 2 ? "si" : x < (col.fe + col.extra) / 2 ? "fe" : "extra");
  const estNombre = (t: string) => /^\[?\d{1,4}\]?$/.test(t.trim());

  const jours = new Map<string, { totalAnnonce: number | null; annule: boolean }>();
  // Par jour : fonction (clé) → personnes nouvelles (hors crochets) et la façon de l'écrire.
  const besoins = new Map<string, Map<string, { quantite: number; nom: string }>>();
  const silhouettes = new Map<string, { nom: string; jours: Set<string> }>();
  let date: string | null = null;

  for (const morceauxBruts of pages) {
    const morceaux = [...morceauxBruts].sort((a, b) => (Math.abs(a.y - b.y) > 0.5 ? b.y - a.y : a.x - b.x));
    const nombres = morceaux.filter((m) => m.x > col.si - 6 && m.x < col.description - 4 && estNombre(m.t));
    let derniere: "si" | "fe" | "extra" | null = null;
    for (const m of morceaux) {
      const texte = m.t.replace(/\s+/g, " ").trim();
      if (Math.abs(m.x - col.date) <= 8) {
        const jour = dateCourte(texte);
        if (jour) {
          date = jour;
          const annule = morceaux.some((o) => Math.abs(o.y - m.y) <= 1.5 && /cancel|annul/i.test(o.t));
          jours.set(jour, { totalAnnonce: null, annule });
          if (annule) avertissements.push(`Le ${formatJour(jour)} est noté annulé dans le document : rien n'est proposé pour ce jour.`);
          derniere = null;
          continue;
        }
      }
      if (!date) continue;
      // Ligne de total du jour (nombres seuls, sans description) : le total EXTRA sert de contrôle.
      if (nombres.includes(m) && categorie(m.x) === "extra" && !morceaux.some((o) => Math.abs(o.y - m.y) <= 1.5 && Math.abs(o.x - col.description) <= 3)) {
        const j = jours.get(date)!;
        if (!j.annule && j.totalAnnonce === null) j.totalAnnonce = Number(texte.replace(/\D/g, ""));
        continue;
      }
      if (Math.abs(m.x - col.description) > 3) continue;
      // Les nombres de la ligne (SI, FE, EXTRA) : la colonne la plus à droite qui n'est pas entre crochets décide.
      const surLaLigne = nombres.filter((n) => Math.abs(n.y - m.y) <= 1.5).sort((a, b) => a.x - b.x);
      const nouveaux = surLaLigne.filter((n) => !/^\[/.test(n.t.trim()));
      const nombre = nouveaux.at(-1) ?? surLaLigne.at(-1);
      const cat: "si" | "fe" | "extra" | null = nombre ? categorie(nombre.x) : derniere;
      derniere = cat;
      if (!cat || jours.get(date)!.annule) continue;
      // Que des nombres entre crochets (« [100] ») : la ligne reprend des personnes déjà comptées ce jour-là.
      if (surLaLigne.length && !nouveaux.length) continue;
      // Suite écrite plus à droite dans la même case (« + 10x NEW Fashionistas TBC »), avant la colonne des notes.
      const suite = morceaux
        .filter((o) => o !== m && Math.abs(o.y - m.y) <= 1.5 && o.x > m.x && o.x < col.description + 190)
        .map((o) => o.t.trim().replace(/^\+\s*/, ""));
      // Virgule = nouvel élément, sauf devant une minuscule (« 3 x Couples kissing, hugging » reste un seul élément).
      const elements = [texte, ...suite].flatMap((t) => t.split(/\s*,(?!\s*[a-zà-ÿ])\s*/));
      for (const brut of elements) {
        const element = brut
          .replace(/\s+TBC\.?\)?$/i, (f) => (f.endsWith(")") ? ")" : ""))
          .replace(/^\((.*)\)?$/, "$1")
          .replace(/\)$/, (f) => (brut.includes("(") && !brut.startsWith("(") ? f : ""))
          .replace(/\s+TBC\.?$/i, "")
          .trim();
        if (!element || /^\[.*\]$/.test(element)) continue; // déjà là plus tôt dans la journée
        const fois = element.match(/^(\d{1,4})\s*[x×]\s*(.+)$/i);
        const entreParentheses = element.match(/^(.+?)\s*\((\d{1,4})\)$/);
        const quantite = fois ? Number(fois[1]) : entreParentheses ? Number(entreParentheses[2]) : 1;
        const nom = sansQuestion((fois ? fois[2] : entreParentheses ? entreParentheses[1] : element).trim());
        if (!nom || quantite <= 0) continue;
        const standIn = /^stand[\s-]*in\b/i.test(nom);
        if (cat === "fe" && !standIn) {
          const cle = `s:${cleNom(nom)}`;
          const s = silhouettes.get(cle) ?? { nom, jours: new Set<string>() };
          s.jours.add(date);
          silhouettes.set(cle, s);
          continue;
        }
        const fonction = standIn ? nom.replace(/^stand[\s-]*in\b\s*/i, "Stand-in ") : nom;
        const cle = cleFonction(fonction);
        const duJour = besoins.get(date) ?? new Map();
        const deja = duJour.get(cle);
        // Une doublure lumière suit son comédien toute la journée : c'est la même personne d'une scène à l'autre.
        const total = standIn ? Math.max(deja?.quantite ?? 0, quantite) : (deja?.quantite ?? 0) + quantite;
        duJour.set(cle, { quantite: total, nom: deja?.nom ?? fonction });
        besoins.set(date, duJour);
      }
    }
  }

  const ecritures = new Map<string, string>();
  for (const duJour of besoins.values()) {
    for (const [cle, e] of duJour) {
      const nom = fonctionAuSingulier(e.nom);
      const deja = ecritures.get(cle);
      if (!deja || nom.length < deja.length) ecritures.set(cle, nom);
    }
  }
  for (const [d, j] of jours) {
    if (j.annule || j.totalAnnonce === null) continue;
    const figuration = [...(besoins.get(d)?.entries() ?? [])].filter(([cle]) => !cle.startsWith("stand in")).reduce((s, [, e]) => s + e.quantite, 0);
    if (figuration !== j.totalAnnonce) avertissements.push(`Le ${formatJour(d)}, le document annonce ${j.totalAnnonce} figurant·es (EXTRA) mais sa liste en compte ${figuration}.`);
  }

  return {
    jours: [...jours.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([d, j]) => ({
        date: d,
        totalAnnonce: j.totalAnnonce,
        besoins: [...(besoins.get(d)?.entries() ?? [])].map(([cle, e]) => ({ fonction: ecritures.get(cle) ?? fonctionAuSingulier(e.nom), quantite: e.quantite })),
      })),
    lignes: [...silhouettes.entries()]
      .map(([cle, s]) => ({ cle, type: "silhouette" as const, numero: null, nom: s.nom, jours: [...s.jours].sort(), episodes: [] }))
      .sort((a, b) => a.nom.localeCompare(b.nom, "fr")),
    avertissements,
  };
}

// Deux écritures qui ne diffèrent que d'une lettre (changée, ajoutée ou retirée).
function unCaractereDePres(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const finA = a.slice(i);
  const finB = b.slice(i);
  return finA.slice(1) === finB.slice(1) || finA.slice(1) === finB || finA === finB.slice(1);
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
  type: "role" | "silhouette" | "doublure";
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
  // Doublures du document sans fiche au Casting : proposées à la création (catégorie Doublure).
  nouvellesDoublures: { cle: string; nom: string; jours: string[]; episode: string | null }[];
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
      // « Doublure Gabriel » n'est pas la fiche du rôle « Gabriel », et inversement.
      if ((c.type === "doublure") !== (r.categorie === "doublure")) note *= 0.3;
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

  const rattachees = new Set(roles.map((r) => r.propose).filter(Boolean));
  const lignesParCle = new Map(dep.lignes.map((l) => [l.cle, l]));
  // L'onglet d'une nouvelle fiche : seulement quand toutes ses séquences sont dans un même épisode connu.
  const episodeSur = (cle: string) => {
    const l = lignesParCle.get(cle);
    return l && !l.horsEpisode && l.episodes.length === 1 ? l.episodes[0] : null;
  };
  const nouvellesDoublures = candidats
    .filter((c) => c.type === "doublure" && !c.cle.startsWith("g:") && !rattachees.has(c.cle))
    .map((c) => ({ cle: c.cle, nom: c.libelle, jours: c.jours, episode: episodeSur(c.cle) }));

  return { journees, journeesAbsentes, candidats, roles, nouvellesDoublures };
}
