// Commissions des enfants du spectacle d'Île-de-France (DRIEETS). Les dates vivent en base
// (minor_commission_dates), modifiables depuis l'écran Mineurs par les comptes propriétaires : la DRIEETS publie
// son calendrier en image dans un PDF, illisible par un programme, d'où la saisie à la main avec le PDF à côté.
// La société dépose dans le département de son siège ; une société étrangère dépose à Paris.
export type ZoneCommission = "idf" | "92";
export type Commission = { zone: ZoneCommission; reunion: string; butoir: string };
export const ZONES_COMMISSION: { zone: ZoneCommission; label: string; court: string }[] = [
  { zone: "idf", label: "Siège en 75, 77, 78, 91, 93, 94 ou 95", court: "75, 77, 78, 91, 93, 94, 95" },
  { zone: "92", label: "Siège dans le 92", court: "92" },
];
export const commissionsDe = (liste: Commission[], zone: ZoneCommission) => liste.filter((c) => c.zone === zone).sort((a, b) => a.reunion.localeCompare(b.reunion));
export const commissionDu = (liste: Commission[], date: string | null | undefined, zone?: ZoneCommission) =>
  liste.find((c) => c.reunion === date && (!zone || c.zone === zone)) ?? null;
export const anneesDe = (liste: Commission[]) => [...new Set(liste.map((c) => Number(c.reunion.slice(0, 4))))].sort();

// Dans la page de la DRIEETS, les adresses des fichiers « calendrier » (le plus récent d'abord, tel que la page les donne).
export function liensCalendrier(html: string, base: string): string[] {
  const liens = [...html.matchAll(/href="([^"]+)"/gi)].map((m) => m[1].replace(/&amp;/g, "&")).filter((h) => /calendrier/i.test(decodeURIComponent(h)) && /\.(pdf|docx?|odt)(\?|$)/i.test(h));
  const absolus = liens.flatMap((h) => { try { const u = new URL(h, base); return u.protocol === "https:" && u.hostname === new URL(base).hostname ? [u.href] : []; } catch { return []; } });
  return [...new Set(absolus)];
}

// Démarches en ligne de dépôt, une par département (page DRIEETS du 22/11/2026).
export const PAGE_DRIEETS = "https://idf.drieets.gouv.fr/enfants-du-spectacle-une-demarche-numerique-par-departement-dile-de-france";
// Modèles officiels à télécharger (même page).
export const MODELES_DRIEETS: { label: string; url: string }[] = [
  { label: "Autorisation parentale (modèle officiel, Word)", url: "https://idf.drieets.gouv.fr/sites/dreets-idf/files/files-spip/docx/autorisation_parentale.docx" },
  { label: "Avis pédagogique — école maternelle et élémentaire (PDF)", url: "https://idf.drieets.gouv.fr/sites/dreets-idf/files/files-spip/pdf/avis_pedagogique_1er_degre_ecole_maternelle-elementaire_.pdf" },
  { label: "Avis pédagogique — collège et lycée (PDF)", url: "https://idf.drieets.gouv.fr/sites/dreets-idf/files/files-spip/pdf/avis_pedagogique_2nd_degre_college-lycee_.pdf" },
  { label: "Thalie Santé ou médecin généraliste ? Comment choisir (PDF)", url: "https://idf.drieets.gouv.fr/sites/dreets-idf/files/files-spip/pdf/thalie_sante_-_schema_suivi_enfants_tous_parcours_v2.pdf" },
  { label: "Guide de la commission des enfants du spectacle (Word)", url: "https://idf.drieets.gouv.fr/sites/dreets-idf/files/files-spip/doc/guide_de_la_commission_des_enfants_du_spectacle.doc" },
];
