// Moins de 16 ans : l'embauche passe par la commission des enfants du spectacle (DRIEETS). À partir du jour des
// 16 ans, plus besoin. Demande de Loïc (30/12/2026) : « des petites alertes », pour ne pas proposer par erreur une date
// qui tombe la veille des 16 ans. Règles pures, sans import : testées telles quelles.

const ISO = /^\d{4}-\d{2}-\d{2}$/;

// « 2027-02-12 » → « 12/02/2027 »
export function dateFr(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}

// Le jour des 16 ans (né·e un 29 février : le 1er mars les années sans 29 février).
export function seizeAnsLe(naissance: string | null | undefined): string | null {
  if (!naissance || !ISO.test(naissance)) return null;
  const annee = Number(naissance.slice(0, 4)) + 16;
  const jour = `${annee}-${naissance.slice(5)}`;
  const d = new Date(`${jour}T00:00:00Z`);
  if (!Number.isFinite(d.getTime())) return null;
  return d.toISOString().slice(0, 10) === jour ? jour : `${annee}-03-01`;
}

// La veille des 16 ans : dernier jour où la DRIEETS est obligatoire.
export function veilleDes16Ans(naissance: string | null | undefined): string | null {
  const le = seizeAnsLe(naissance);
  if (!le) return null;
  const d = new Date(`${le}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

// Vrai si la personne a moins de 16 ans ce jour-là. Sans date de naissance : on ne sait pas, donc pas d'alerte.
export function moinsDe16Le(naissance: string | null | undefined, jour: string): boolean {
  const le = seizeAnsLe(naissance);
  return !!le && ISO.test(jour) && jour < le;
}

// Sur la fiche, aujourd'hui.
export function alerteFiche(naissance: string | null | undefined, aujourdhui: string): string | null {
  const le = seizeAnsLe(naissance);
  if (!le || !moinsDe16Le(naissance, aujourdhui)) return null;
  return `Moins de 16 ans : embauche sans DRIEETS à partir du ${dateFr(le)} (ses 16 ans). Avant cette date, autorisation DRIEETS obligatoire.`;
}

// Sur une carte de liste : court.
export function alerteCourte(naissance: string | null | undefined, aujourdhui: string): string | null {
  const veille = veilleDes16Ans(naissance);
  if (!veille || !moinsDe16Le(naissance, aujourdhui)) return null;
  return `Moins de 16 ans jusqu'au ${dateFr(veille)}`;
}

// Sur un booking, au jour du tournage.
export function alerteJour(naissance: string | null | undefined, jour: string): string | null {
  const le = seizeAnsLe(naissance);
  if (!le || !moinsDe16Le(naissance, jour)) return null;
  return `Moins de 16 ans ce jour-là : DRIEETS obligatoire (16 ans le ${dateFr(le)})`;
}

// Où en est le dossier DRIEETS d'un·e mineur·e sur un projet (30/12/2026, Loïc : « l'info dossier en cours ou
// autorisation DRIEETS », en simple avertissement). « complet » = tout est reçu et validé dans Mineurs / DRIEETS.
export type EtatDossier = "complet" | "en_cours" | "aucun";
export type DossierMineur = { etat: EtatDossier; commission: string | null };

export function etatDossier(ouvert: boolean, complet: boolean): EtatDossier {
  return complet ? "complet" : ouvert ? "en_cours" : "aucun";
}

// « ⏳ Dossier DRIEETS en cours · commission le 04/02/2027 » : l'état se lit au symbole et aux mots.
export function phraseDossier(d: DossierMineur | null | undefined, aujourdhui: string): string {
  const etat = d?.etat ?? "aucun";
  if (etat === "aucun") return "✕ Aucun dossier DRIEETS ouvert";
  const commission = d?.commission ? ` · commission ${d.commission < aujourdhui ? "passée le" : "le"} ${dateFr(d.commission)}` : "";
  return `${etat === "complet" ? "✓ Dossier DRIEETS complet et validé" : "⏳ Dossier DRIEETS en cours"}${commission}`;
}

// Dans la liste des bookings affichés : qui a moins de 16 ans le jour de son booking, parmi celles et ceux qui viennent.
// Une personne n'est citée qu'une fois, même si elle a plusieurs jours.
export function moins16DansLaJournee(
  lignes: { nom: string; naissance: string | null | undefined; jour: string; vient: boolean; dossier?: DossierMineur | null }[]
): { nom: string; seizeAnsLe: string; dossier: DossierMineur | null }[] {
  const vus = new Set<string>();
  const liste: { nom: string; seizeAnsLe: string; dossier: DossierMineur | null }[] = [];
  for (const l of lignes) {
    if (!l.vient || !moinsDe16Le(l.naissance, l.jour)) continue;
    const cle = `${l.nom}|${l.naissance}`;
    if (vus.has(cle)) continue;
    vus.add(cle);
    liste.push({ nom: l.nom, seizeAnsLe: seizeAnsLe(l.naissance)!, dossier: l.dossier ?? null });
  }
  return liste;
}

// Avant d'ajouter des dates : pour chaque personne, les dates choisies qui tombent avant ses 16 ans.
export function datesAvant16Ans(
  personnes: { nom: string; naissance: string | null | undefined }[],
  dates: string[]
): { nom: string; seizeAnsLe: string; dates: string[] }[] {
  return personnes
    .map((p) => ({ nom: p.nom, seizeAnsLe: seizeAnsLe(p.naissance), dates: [...dates].sort().filter((d) => moinsDe16Le(p.naissance, d)) }))
    .filter((p): p is { nom: string; seizeAnsLe: string; dates: string[] } => !!p.seizeAnsLe && p.dates.length > 0);
}

// « Lina LIU aura moins de 16 ans le 11/02 (16 ans le 12/02/2027) »
export function phraseAvant16Ans(p: { nom: string; seizeAnsLe: string; dates: string[] }): string {
  const jours = p.dates.map((d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`);
  const liste = jours.length <= 3 ? jours.join(", ") : `${jours.slice(0, 3).join(", ")}… (${jours.length} dates)`;
  return `${p.nom} aura moins de 16 ans le ${liste} (16 ans le ${dateFr(p.seizeAnsLe)})`;
}
