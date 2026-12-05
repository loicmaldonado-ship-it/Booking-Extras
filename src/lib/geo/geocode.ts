import "server-only";
import { pointValide, type Point } from "./distance";

// Géocodage par la Base Adresse Nationale (service public, gratuit, sans clé) : l'adresse d'un profil n'est envoyée
// à aucun service privé.
const BAN = "https://api-adresse.data.gouv.fr/search/";

async function chercher(q: string, codePostal?: string | null): Promise<{ point: Point; score: number } | null> {
  const url = new URL(BAN);
  url.searchParams.set("q", q);
  url.searchParams.set("limit", "1");
  if (codePostal && /^\d{5}$/.test(codePostal)) url.searchParams.set("postcode", codePostal);
  const controle = new AbortController();
  const minuteur = setTimeout(() => controle.abort(), 4000);
  try {
    const res = await fetch(url, { signal: controle.signal, cache: "no-store" });
    if (!res.ok) return null;
    const json = (await res.json()) as { features?: { geometry?: { coordinates?: number[] }; properties?: { score?: number } }[] };
    const f = json.features?.[0];
    const [lng, lat] = f?.geometry?.coordinates ?? [];
    const point = pointValide(lat, lng);
    return point ? { point, score: f?.properties?.score ?? 0 } : null;
  } catch {
    return null;
  } finally {
    clearTimeout(minuteur);
  }
}

// Clé de l'adresse utilisée pour le calcul : on ne recalcule que si elle change.
export function cleAdresse(a: { adresse?: string | null; code_postal?: string | null; ville?: string | null }): string {
  return [a.adresse, a.code_postal, a.ville]
    .map((v) => (v ?? "").toLowerCase().replace(/\s+/g, " ").trim())
    .join("|");
}

// Adresse d'un profil : l'adresse précise si elle est bien reconnue, sinon le centre de la commune (code postal + ville).
export async function geocoderAdresse(a: {
  adresse?: string | null;
  code_postal?: string | null;
  ville?: string | null;
}): Promise<Point | null> {
  const adresse = (a.adresse ?? "").trim();
  const cp = (a.code_postal ?? "").trim();
  const ville = (a.ville ?? "").trim();
  if (!adresse && !cp && !ville) return null;
  if (adresse) {
    const precis = await chercher([adresse, cp, ville].filter(Boolean).join(" "), cp);
    if (precis && precis.score >= 0.5) return precis.point;
  }
  if (!cp && !ville) return null;
  return (await chercher([cp, ville].filter(Boolean).join(" "), cp))?.point ?? null;
}

// Lieu saisi librement (adresse, ville ou code postal : « 75001 »).
export async function geocoderLieu(texte: string): Promise<Point | null> {
  const t = texte.trim();
  if (!t) return null;
  const cp = /^\d{5}$/.test(t) ? t : null;
  return (await chercher(t, cp))?.point ?? null;
}

// Lieu de tournage saisi à la main (« Studio de Boulogne », « 12 rue … ») : on ne garde la position que si l'adresse
// est bien reconnue, pour ne pas planter un repère au hasard sur la carte.
export async function geocoderLieuSur(texte: string): Promise<Point | null> {
  const t = texte.trim();
  if (!t) return null;
  const trouve = await chercher(t, /^\d{5}$/.test(t) ? t : null);
  return trouve && trouve.score >= 0.5 ? trouve.point : null;
}
