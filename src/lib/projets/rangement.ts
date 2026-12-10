// Rangement et habillage des projets sur la page Projets (10/12/2026) : par moment du tournage, avec une image.
// Tout est calculé ici, sans accès à la base, pour être testé.

export type ProjetCarte = {
  id: string;
  nom: string;
  type: string | null;
  realisateur: string | null;
  societe_production: string | null;
  diffuseur: string | null;
  confidentiel: boolean;
  nom_code: string | null;
  date_debut: string | null;
  date_fin: string | null;
  lieu: string | null;
  archive: boolean;
  // Image ajoutée pour le projet, sinon logo de la production (documents), sinon photo des annonces.
  image: ImageProjet | null;
  couleur: string | null;
  annoncesEnLigne: number;
  roles: number;
  journeesAVenir: number;
};

// « source » : d'où vient l'image (seule l'image ajoutée pour le projet peut être retirée depuis la carte).
export type ImageProjet = { url: string; cadrage: "plein" | "logo"; source: "image" | "logo" | "annonces" };

// Un logo se montre en entier sur fond clair ; une image ajoutée ou une photo remplit le cadre.
export function imageProjet(sources: { image: string | null; logo: string | null; photoAnnonces: string | null }): ImageProjet | null {
  if (sources.image) return { url: sources.image, cadrage: "plein", source: "image" };
  if (sources.logo) return { url: sources.logo, cadrage: "logo", source: "logo" };
  if (sources.photoAnnonces) return { url: sources.photoAnnonces, cadrage: "plein", source: "annonces" };
  return null;
}

export type Moment = "tournage" | "preparation" | "termine" | "archive";

const JOUR = 24 * 60 * 60 * 1000;
function joursEntre(a: string, b: string): number {
  return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / JOUR);
}

// Où en est le tournage, en toutes lettres (jamais par la seule couleur).
export function momentProjet(
  p: { date_debut: string | null; date_fin: string | null; archive: boolean },
  aujourdhui: string
): { moment: Moment; libelle: string } {
  if (p.archive) return { moment: "archive", libelle: "Archivé" };
  const debut = p.date_debut?.slice(0, 10) ?? null;
  const fin = p.date_fin?.slice(0, 10) ?? null;
  if (!debut) return { moment: "preparation", libelle: "Dates à préciser" };
  if (debut > aujourdhui) {
    const j = joursEntre(aujourdhui, debut);
    return { moment: "preparation", libelle: j === 1 ? "Tournage demain" : `Tournage dans ${j} jours` };
  }
  if (fin && fin < aujourdhui) return { moment: "termine", libelle: "Tournage terminé" };
  if (!fin) return { moment: "tournage", libelle: "En tournage" };
  const reste = joursEntre(aujourdhui, fin);
  return { moment: "tournage", libelle: reste === 0 ? "En tournage · dernier jour" : `En tournage · encore ${reste + 1} jours` };
}

export const TITRES_MOMENT: Record<Moment, { titre: string; aide: string }> = {
  tournage: { titre: "🎬 En tournage", aide: "ça tourne en ce moment" },
  preparation: { titre: "⏳ En préparation", aide: "le tournage n’a pas commencé" },
  termine: { titre: "✔ Tournage terminé", aide: "à archiver quand tout est réglé" },
  archive: { titre: "📦 Archivés", aide: "rangés, consultables à tout moment" },
};

const ORDRE: Moment[] = ["tournage", "preparation", "termine", "archive"];

function sansAccent(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("fr-FR");
}

export function filtrerProjets<T extends Pick<ProjetCarte, "nom" | "nom_code" | "realisateur" | "societe_production" | "diffuseur" | "lieu" | "type">>(
  projets: T[],
  filtre: { recherche: string; type: string | null }
): T[] {
  const mots = sansAccent(filtre.recherche).split(/\s+/).filter(Boolean);
  return projets.filter((p) => {
    if (filtre.type && p.type !== filtre.type) return false;
    if (mots.length === 0) return true;
    const texte = sansAccent([p.nom, p.nom_code, p.realisateur, p.societe_production, p.diffuseur, p.lieu].filter(Boolean).join(" "));
    return mots.every((m) => texte.includes(m));
  });
}

// Groupes dans l'ordre : en tournage, en préparation (le plus proche d'abord, sans date à la fin), terminés (le plus
// récent d'abord), archivés (par nom). Les groupes vides ne sont pas rendus.
export function rangerProjets<T extends Pick<ProjetCarte, "nom" | "date_debut" | "date_fin" | "archive">>(
  projets: T[],
  aujourdhui: string
): { moment: Moment; projets: (T & { libelleMoment: string })[] }[] {
  const parMoment = new Map<Moment, (T & { libelleMoment: string })[]>();
  for (const p of projets) {
    const { moment, libelle } = momentProjet(p, aujourdhui);
    const liste = parMoment.get(moment) ?? [];
    liste.push({ ...p, libelleMoment: libelle });
    parMoment.set(moment, liste);
  }
  const parNom = (a: T, b: T) => a.nom.localeCompare(b.nom, "fr", { sensitivity: "base" });
  const tris: Record<Moment, (a: T, b: T) => number> = {
    tournage: (a, b) => (a.date_fin ?? "9999").localeCompare(b.date_fin ?? "9999") || parNom(a, b),
    preparation: (a, b) => (a.date_debut ?? "9999").localeCompare(b.date_debut ?? "9999") || parNom(a, b),
    termine: (a, b) => (b.date_fin ?? "").localeCompare(a.date_fin ?? "") || parNom(a, b),
    archive: parNom,
  };
  return ORDRE.filter((m) => parMoment.has(m)).map((m) => ({ moment: m, projets: parMoment.get(m)!.sort(tris[m]) }));
}

// Projets « en cours » du tableau de bord : en tournage d'abord, puis en préparation (le plus proche d'abord).
// Les tournages terminés et les archivés restent sur la page Projets.
export function projetsEnCours<T extends { nom: string; date_debut: string | null; date_fin: string | null; archive: boolean }>(
  projets: T[],
  aujourdhui: string,
  max: number
): { visibles: (T & { libelleMoment: string; moment: Moment })[]; caches: number } {
  const enCours = rangerProjets(projets, aujourdhui)
    .filter((g) => g.moment === "tournage" || g.moment === "preparation")
    .flatMap((g) => g.projets.map((p) => ({ ...p, moment: g.moment })));
  return { visibles: enCours.slice(0, max), caches: Math.max(0, enCours.length - max) };
}

// Sans image ni logo : un fond de couleur tiré du nom (toujours le même pour un projet), avec ses initiales.
const FONDS = ["#4c3a78", "#4a5f45", "#1e3a8a", "#7a2e4d", "#8a4b12", "#1f5f66"];
export function fondProjet(nom: string, couleur: string | null): string {
  if (couleur && /^#[0-9a-f]{6}$/i.test(couleur)) return couleur;
  let h = 0;
  for (const c of nom) h = (h * 31 + c.codePointAt(0)!) >>> 0;
  return FONDS[h % FONDS.length];
}

export function initialesProjet(nom: string): string {
  const mots = nom.split(/[\s'’\-]+/).filter((m) => /^\p{L}|^\d/u.test(m));
  const utiles = mots.filter((m) => m.length > 2 || /^\d/.test(m));
  const choisis = (utiles.length >= 2 ? utiles : mots).slice(0, 3);
  return choisis.map((m) => m[0].toLocaleUpperCase("fr-FR")).join("") || "?";
}
