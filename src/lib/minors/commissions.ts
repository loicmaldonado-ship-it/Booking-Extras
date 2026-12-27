// Calendrier officiel des réunions de la commission des enfants du spectacle d'Île-de-France, année 2027
// (DRIEETS, mis à jour le 23/09/2026) :
// https://idf.drieets.gouv.fr/sites/dreets-idf/files/2026-09/CALENDRIER%20des%20commission%20enfants%20du%20spectacle%202027.pdf
// La société dépose dans le département de son siège ; une société étrangère dépose à Paris. « Les dossiers
// incomplets ne sont pas présentés en commission. » À remplacer chaque année quand la DRIEETS publie le suivant.
export type ZoneCommission = "idf" | "92";
export const ZONES_COMMISSION: { zone: ZoneCommission; label: string }[] = [
  { zone: "idf", label: "Siège en 75, 77, 78, 91, 93, 94 ou 95" },
  { zone: "92", label: "Siège dans le 92" },
];
// [date de réunion, date butoir pour le dépôt des dossiers]
const BUTOIRS = ["2026-12-01", "2027-01-04", "2027-02-01", "2027-03-01", "2027-04-01", "2027-05-03", "2027-06-01", "2027-07-01", "2027-09-01", "2027-10-04", "2027-11-02"];
const REUNIONS: Record<ZoneCommission, string[]> = {
  idf: ["2027-01-07", "2027-02-04", "2027-03-04", "2027-04-01", "2027-05-13", "2027-06-10", "2027-07-08", "2027-09-09", "2027-10-07", "2027-11-04", "2027-12-02"],
  "92": ["2027-01-05", "2027-02-02", "2027-03-02", "2027-03-30", "2027-05-11", "2027-06-08", "2027-07-06", "2027-09-07", "2027-10-05", "2027-11-02", "2027-11-30"],
};
export const COMMISSIONS: { zone: ZoneCommission; reunion: string; butoir: string }[] = (Object.keys(REUNIONS) as ZoneCommission[])
  .flatMap((zone) => REUNIONS[zone].map((reunion, i) => ({ zone, reunion, butoir: BUTOIRS[i] })));

export const commissionsDe = (zone: ZoneCommission) => COMMISSIONS.filter((c) => c.zone === zone);
// La réunion officielle qui tombe ce jour-là (une date ne figure que dans une des deux colonnes, sauf le 2 novembre
// qui est aussi une date butoir : on ne regarde que les réunions).
export const commissionDu = (date: string | null | undefined, zone?: ZoneCommission) =>
  COMMISSIONS.find((c) => c.reunion === date && (!zone || c.zone === zone)) ?? null;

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
