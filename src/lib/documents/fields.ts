export type DocumentField = "fonction" | "telephone" | "email" | "age" | "ville" | "sexe" | "pronom";

export const DOCUMENT_FIELDS: { key: DocumentField; label: string }[] = [
  { key: "fonction", label: "Fonction" },
  { key: "telephone", label: "Téléphone" },
  { key: "email", label: "Email" },
  { key: "age", label: "Âge" },
  { key: "ville", label: "Ville" },
  { key: "sexe", label: "Genre" },
  { key: "pronom", label: "Pronom" },
];

export function parseFields(raw: string | string[] | undefined): Set<DocumentField> {
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const valid = new Set(DOCUMENT_FIELDS.map((f) => f.key));
  return new Set(list.filter((f): f is DocumentField => valid.has(f as DocumentField)));
}

// null = pas de sélection, on garde tout. Set (même vide) = filtrer sur ces ids.
export function parseIds(raw: string | undefined): Set<string> | null {
  if (!raw) return null;
  const ids = raw.split(",").map((s) => s.trim()).filter(Boolean);
  return ids.length > 0 ? new Set(ids) : null;
}

export function formatHeureConvocation(heure: string) {
  const [h, m] = heure.slice(0, 5).split(":");
  return `${h}H${m}`;
}

// Jour, mois et année « d'aujourd'hui » à Paris, quelle que soit l'heure du serveur : un serveur en UTC retarderait
// d'un jour entre minuit et 1 h–2 h à Paris, et une personne qui a 16 ans aujourd'hui serait comptée encore 15.
function aujourdhuiAParis(maintenant: Date): { annee: number; mois: number; jour: number } {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(maintenant);
  const lire = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { annee: lire("year"), mois: lire("month"), jour: lire("day") };
}

// Âge en années pleines à la date du jour (heure de Paris). `maintenant` sert aux tests.
export function computeAge(dateNaissance: string | null, maintenant: Date = new Date()): number | null {
  if (!dateNaissance) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateNaissance);
  if (!m) return null;
  const [annee, mois, jour] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (!(mois >= 1 && mois <= 12 && jour >= 1 && jour <= 31)) return null;
  const auj = aujourdhuiAParis(maintenant);
  let age = auj.annee - annee;
  if (auj.mois < mois || (auj.mois === mois && auj.jour < jour)) age--;
  return age;
}
