// Rappels de l'équipe (11/12/2026) — partie pure : types, nom de la page d'origine, échéance en toutes lettres, tri
// et filtres. Aucune lecture de base ici (module importable tel quel dans les tests).

export const RAPPEL_MAX = 500;

export type RappelEquipe = {
  id: string;
  // Fil du rappel (« general » ou identifiant de projet) et son nom affiché.
  cle: string;
  fil: string;
  texte: string;
  de: string;
  // Photo de profil de la personne qui demande, puis de celle à qui la demande est confiée (null : ses initiales).
  dePhoto: string | null;
  deMoi: boolean;
  // Personne à qui la demande est confiée ; null = toute l'équipe.
  pour: string | null;
  pourPhoto: string | null;
  pourMoi: boolean;
  // « 2026-12-18 », ou null.
  echeance: string | null;
  pageLien: string | null;
  pageNom: string | null;
  le: string;
  fait: boolean;
  faitLe: string | null;
  faitPar: string | null;
  // La personne connectée peut-elle le supprimer (elle l'a écrit, ou il lui est confié) ?
  supprimable: boolean;
};

export type MembreEquipe = { id: string; nom: string };

export type FiltreRappels = "moi" | "page" | "fil" | "faits";

const PAGES: [string, string][] = [
  ["/figurants", "Base Profils"],
  ["/projets", "Projets"],
  ["/annonces", "Annonces & candidatures"],
  ["/candidatures", "Candidatures"],
  ["/bookings", "Bookings"],
  ["/essayages", "Essayages"],
  ["/casting", "Casting"],
  ["/partage", "Partage"],
  ["/modeles", "Modèles"],
  ["/bareme", "Barème"],
  ["/mineurs", "Mineurs / DRIEETS"],
  ["/rgpd", "RGPD"],
  ["/equipe", "Équipe"],
  ["/admin", "Admin"],
  ["/aide", "Guide"],
  ["/mon-compte", "Mon compte"],
];

// Nom de la section d'une page, tel qu'il est écrit dans le menu.
export function nomDePage(pathname: string): string {
  if (pathname === "/" || pathname === "") return "Tableau de bord";
  const trouve = PAGES.find(([prefixe]) => pathname === prefixe || pathname.startsWith(`${prefixe}/`));
  return trouve ? trouve[1] : "Page";
}

// « Casting · Projet de test » : la section, puis le titre affiché sur la page s'il y en a un.
export function nomDePageComplet(pathname: string, titre: string | null | undefined): string {
  const section = nomDePage(pathname);
  const propre = (titre ?? "").replace(/\s+/g, " ").trim();
  return (propre && propre.toLowerCase() !== section.toLowerCase() ? `${section} · ${propre}` : section).slice(0, 120);
}

// Adresse d'une page du site, ou null : jamais d'adresse vers un autre site, ni trop longue.
export function pageLienPropre(lien: unknown): string | null {
  if (typeof lien !== "string") return null;
  const l = lien.trim();
  if (!l.startsWith("/") || l.startsWith("//") || l.includes("\\") || /[\u0000-\u001f]/.test(l)) return null;
  if (l.length <= 300) return l;
  // Trop longue (filtres dans l'adresse) : on garde la page, sans ses réglages.
  const chemin = l.split("?")[0];
  return chemin.length <= 300 ? chemin : null;
}

// La demande a-t-elle été écrite depuis cette page ? (même page, quels que soient les filtres de l'adresse)
export function memePage(pageLien: string | null, pathname: string): boolean {
  return !!pageLien && pageLien.split(/[?#]/)[0] === pathname;
}

// « 2026-12-18 », ou null si la date n'est pas valable.
export function echeancePropre(valeur: unknown): string | null {
  if (typeof valeur !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(valeur)) return null;
  const d = new Date(`${valeur}T12:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== valeur ? null : valeur;
}

// Jour d'aujourd'hui à Paris, « 2026-12-11 ».
export function aujourdhuiParis(maintenant = new Date()): string {
  return new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(maintenant);
}

const jourSuivant = (jour: string, n: number) => new Date(Date.parse(`${jour}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

// Échéance en toutes lettres — le retard est écrit, jamais seulement coloré.
export function echeanceTexte(echeance: string, aujourdhui: string): { texte: string; enRetard: boolean } {
  const jour = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", weekday: "short", day: "numeric", month: "numeric" }).format(new Date(`${echeance}T12:00:00Z`));
  if (echeance < aujourdhui) return { texte: `en retard (c'était pour ${echeance === jourSuivant(aujourdhui, -1) ? "hier" : `le ${jour}`})`, enRetard: true };
  if (echeance === aujourdhui) return { texte: "pour aujourd'hui", enRetard: false };
  if (echeance === jourSuivant(aujourdhui, 1)) return { texte: "pour demain", enRetard: false };
  return { texte: `pour le ${jour}`, enRetard: false };
}

// À faire : d'abord ce qui a une échéance (la plus proche en premier), puis le reste, du plus récent au plus ancien.
// Faits : le dernier coché en premier.
export function trierRappels(rappels: RappelEquipe[]): RappelEquipe[] {
  return [...rappels].sort((a, b) => {
    if (a.fait !== b.fait) return a.fait ? 1 : -1;
    if (a.fait) return (b.faitLe ?? "").localeCompare(a.faitLe ?? "");
    if (a.echeance && b.echeance && a.echeance !== b.echeance) return a.echeance.localeCompare(b.echeance);
    if (!!a.echeance !== !!b.echeance) return a.echeance ? -1 : 1;
    return b.le.localeCompare(a.le);
  });
}

// « Pour moi » : mes demandes à faire, tous fils confondus. « Cette page » et « Ce fil » : ce qui reste à faire là.
// « Faits » : ce qui a été coché dans le fil affiché.
export function filtrerRappels(rappels: RappelEquipe[], filtre: FiltreRappels, ou: { cle: string; pathname: string }): RappelEquipe[] {
  const garde = (r: RappelEquipe) =>
    filtre === "faits" ? r.fait && r.cle === ou.cle
    : r.fait ? false
    : filtre === "moi" ? r.pourMoi
    : filtre === "page" ? memePage(r.pageLien, ou.pathname)
    : r.cle === ou.cle;
  return trierRappels(rappels.filter(garde));
}
