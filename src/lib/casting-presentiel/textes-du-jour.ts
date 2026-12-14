// Textes à avoir sous la main le jour du casting présentiel : un par rôle vu ce jour-là (14/12/2026, demande de Loïc).
// Le texte d'un rôle est le PDF chargé dans « ⚙️ Calibrer » ; un rôle sans PDF reste listé, pour qu'on voie qu'il manque.
// Le document téléchargé met une page de titre au nom du rôle devant chaque extrait (« le rôle écrit au début »).

export type RoleAvecTexte = { id: string; nom: string; pdf_storage_path?: string | null; pdf_filename?: string | null };

export type ProfilDuJour = { nom: string; heure: string | null };

export type TexteDuJour = {
  roleId: string;
  role: string;
  // Qui passe pour ce rôle ce jour-là, dans l'ordre de passage (sans créneau : à la fin, par ordre alphabétique).
  profils: ProfilDuJour[];
  aUnTexte: boolean;
  // Nom du fichier téléchargé : celui du rôle, plus parlant le jour J que le nom du PDF d'origine.
  nomFichier: string;
};

// Nom de fichier sans rien qui gêne un ordinateur : pas de / \ : * ? " < > |, pas de point ni d'espace au bout.
export function nomDeFichierSur(nom: string, secours = "fichier"): string {
  const propre = nom
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[. ]+$/, "")
    .slice(0, 120)
    .trim();
  return propre || secours;
}

// Deux fichiers ne portent jamais le même nom : « Texte.pdf », « Texte (2).pdf »…
export function nomsUniques(noms: string[]): string[] {
  const vus = new Map<string, number>();
  return noms.map((nom) => {
    const cle = nom.toLocaleLowerCase("fr");
    const deja = vus.get(cle) ?? 0;
    vus.set(cle, deja + 1);
    if (deja === 0) return nom;
    const point = nom.lastIndexOf(".");
    return point > 0 ? `${nom.slice(0, point)} (${deja + 1})${nom.slice(point)}` : `${nom} (${deja + 1})`;
  });
}

export function textesDuJour(
  roles: RoleAvecTexte[],
  entrees: { role_id: string | null; nom: string; heure: string | null }[]
): TexteDuJour[] {
  const parRole = new Map<string, ProfilDuJour[]>();
  for (const e of entrees) {
    if (!e.role_id) continue;
    const liste = parRole.get(e.role_id) ?? [];
    liste.push({ nom: e.nom, heure: e.heure });
    parRole.set(e.role_id, liste);
  }
  const vus = roles
    .filter((r) => parRole.has(r.id))
    .sort((a, b) => a.nom.localeCompare(b.nom, "fr", { numeric: true, sensitivity: "base" }));
  const noms = nomsUniques(vus.map((r) => `Texte - ${nomDeFichierSur(r.nom, "rôle")}.pdf`));
  return vus.map((r, i) => ({
    roleId: r.id,
    role: r.nom,
    // L'ordre d'arrivée des entrées (alphabétique) est gardé à heure égale : le tri est stable.
    profils: [...(parRole.get(r.id) ?? [])].sort((a, b) => {
      if (a.heure === b.heure) return 0;
      if (a.heure === null) return 1;
      if (b.heure === null) return -1;
      return a.heure.localeCompare(b.heure);
    }),
    aUnTexte: Boolean(r.pdf_storage_path),
    nomFichier: noms[i],
  }));
}

// « Textes du 14-12-2026.pdf » : la date de la journée, lisible dans le dossier Téléchargements.
export function nomDocumentTextes(date: string): string {
  const [annee, mois, jour] = date.split("-");
  return annee && mois && jour ? `Textes du ${jour}-${mois}-${annee}.pdf` : "Textes du jour.pdf";
}

// Les polices de base d'un PDF n'ont que l'alphabet latin courant : le reste (émojis, autres alphabets) sortirait
// en caractères abîmés sur la page de titre. On garde les accents français, on simplifie ce qui peut l'être.
const REMPLACEMENTS: Record<string, string> = {
  "’": "'", "‘": "'", "‚": ",", "“": '"', "”": '"', "„": '"', "–": "-", "—": "-", "‑": "-", "…": "...",
  "Ł": "L", "ł": "l", "Đ": "D", "đ": "d", "ı": "i",
  "œ": "oe", "Œ": "OE"," ": " ", " ": " ", " ": " ",
};
export function texteImprimable(texte: string): string {
  let sortie = "";
  for (const signe of texte.normalize("NFC")) {
    if (signe in REMPLACEMENTS) {
      sortie += REMPLACEMENTS[signe];
      continue;
    }
    const code = signe.codePointAt(0) ?? 0;
    if ((code >= 0x20 && code <= 0x7e) || (code >= 0xa1 && code <= 0xff)) {
      sortie += signe;
      continue;
    }
    // Lettre accentuée hors alphabet courant (Ł, ő, ș…) : la lettre de base si elle existe, sinon rien.
    const base = signe.normalize("NFD").replace(/[̀-ͯ]/g, "");
    if (base.length === 1 && base.charCodeAt(0) >= 0x41 && base.charCodeAt(0) <= 0x7a) sortie += base;
    else if (/\s/.test(signe)) sortie += " ";
  }
  return sortie.replace(/ {2,}/g, " ").trim();
}

// Sommaire du document complet : à quelle page commence chaque rôle (sa page de titre), couverture comptée.
export function pagesDuSommaire(roles: { role: string; nbPages: number | null }[]): { role: string; page: number | null }[] {
  let suivante = 2; // page 1 = couverture
  return roles.map((r) => {
    if (r.nbPages === null) return { role: r.role, page: null };
    const page = suivante;
    suivante += 1 + r.nbPages;
    return { role: r.role, page };
  });
}
