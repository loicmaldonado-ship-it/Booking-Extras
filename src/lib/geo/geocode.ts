import "server-only";
import { pointValide, type Point } from "./distance";

// Géocodage par la Base Adresse Nationale (service public, gratuit, sans clé) : l'adresse d'un profil n'est envoyée
// à aucun service privé.
const BAN = "https://api-adresse.data.gouv.fr/search/";

// Panne du service (réseau, délai dépassé, trop de demandes, erreur serveur) : différente de « adresse introuvable ».
// Une panne ne doit jamais être enregistrée comme « introuvable » (on réessaiera à la prochaine ouverture).
export class PanneGeocodage extends Error {}

function normaliserCodePostal(cp?: string | null): string {
  const c = (cp ?? "").replace(/\s+/g, "");
  return /^\d{5}$/.test(c) ? c : "";
}

async function chercher(q: string, codePostal?: string | null, essai = 0): Promise<{ point: Point; score: number } | null> {
  const url = new URL(BAN);
  url.searchParams.set("q", q);
  url.searchParams.set("limit", "1");
  const cp = normaliserCodePostal(codePostal);
  if (cp) url.searchParams.set("postcode", cp);
  const controle = new AbortController();
  const minuteur = setTimeout(() => controle.abort(), 5000);
  try {
    const res = await fetch(url, { signal: controle.signal, cache: "no-store" });
    // Trop de demandes ou erreur du service : une seule nouvelle tentative après une courte pause, puis panne.
    if (res.status === 429 || res.status >= 500) {
      if (essai < 1) {
        await new Promise((r) => setTimeout(r, 400));
        return chercher(q, codePostal, essai + 1);
      }
      throw new PanneGeocodage(`BAN ${res.status}`);
    }
    // Requête refusée (texte trop court…) : rien à trouver.
    if (!res.ok) return null;
    const json = (await res.json()) as { features?: { geometry?: { coordinates?: number[] }; properties?: { score?: number } }[] };
    const f = json.features?.[0];
    const [lng, lat] = f?.geometry?.coordinates ?? [];
    const point = pointValide(lat, lng);
    return point ? { point, score: f?.properties?.score ?? 0 } : null;
  } catch (e) {
    if (e instanceof PanneGeocodage) throw e;
    throw new PanneGeocodage(e instanceof Error ? e.message : "BAN");
  } finally {
    clearTimeout(minuteur);
  }
}

// Clé de l'adresse utilisée pour le calcul : on ne recalcule que si elle change. Le préfixe de version force un
// nouveau calcul de tout le monde quand la méthode s'améliore (v2 : pannes non enregistrées, code postal erroné toléré).
export function cleAdresse(a: { adresse?: string | null; code_postal?: string | null; ville?: string | null }): string {
  return (
    "v2|" +
    [a.adresse, a.code_postal, a.ville].map((v) => (v ?? "").toLowerCase().replace(/\s+/g, " ").trim()).join("|")
  );
}

// Position à jour pour l'adresse actuelle ? Une position trouvée sous l'ancienne méthode (clé sans « v2| ») reste valable ;
// un « introuvable » ancien est réessayé une fois (il pouvait venir d'une panne du service).
export function geoAJour(a: {
  adresse?: string | null;
  code_postal?: string | null;
  ville?: string | null;
  lat?: number | null;
  lng?: number | null;
  geo_cle?: string | null;
}): boolean {
  const cle = cleAdresse(a);
  if (a.geo_cle === cle) return true;
  return a.lat != null && a.lng != null && a.geo_cle === cle.slice(3);
}

// Y a-t-il quelque chose à localiser (adresse, code postal ou ville renseignés) ?
export function adresseRenseignee(a: { adresse?: string | null; code_postal?: string | null; ville?: string | null }): boolean {
  return [a.adresse, a.code_postal, a.ville].some((v) => (v ?? "").trim() !== "");
}

// Adresse d'un profil : l'adresse précise si elle est bien reconnue, sinon la commune (code postal + ville), sinon la
// ville seule (code postal erroné ou absent). Lève PanneGeocodage si le service est en panne.
export async function geocoderAdresse(a: {
  adresse?: string | null;
  code_postal?: string | null;
  ville?: string | null;
}): Promise<Point | null> {
  const adresse = (a.adresse ?? "").trim();
  const cp = normaliserCodePostal(a.code_postal);
  const ville = (a.ville ?? "").trim();
  if (!adresse && !cp && !ville) return null;
  if (adresse) {
    const precis = await chercher([adresse, cp, ville].filter(Boolean).join(" "), cp);
    if (precis && precis.score >= 0.5) return precis.point;
    // Code postal faux : l'adresse avec la seule ville.
    if (ville && cp) {
      const sansCp = await chercher([adresse, ville].join(" "));
      if (sansCp && sansCp.score >= 0.6) return sansCp.point;
    }
  }
  if (cp || ville) {
    const commune = await chercher([cp, ville].filter(Boolean).join(" "), cp);
    if (commune) return commune.point;
  }
  if (ville && cp) return (await chercher(ville))?.point ?? null;
  return null;
}

// Lieu saisi librement (adresse, ville ou code postal : « 75001 »).
export async function geocoderLieu(texte: string): Promise<Point | null> {
  const t = texte.trim();
  if (!t) return null;
  const cp = /^\d{5}$/.test(t) ? t : null;
  try {
    return (await chercher(t, cp))?.point ?? null;
  } catch {
    return null;
  }
}

// Lieu de tournage saisi à la main (« Studio de Boulogne », « 12 rue … ») : on ne garde la position que si l'adresse
// est bien reconnue, pour ne pas planter un repère au hasard sur la carte.
export async function geocoderLieuSur(texte: string): Promise<Point | null> {
  const t = texte.trim();
  if (!t) return null;
  try {
    const trouve = await chercher(t, /^\d{5}$/.test(t) ? t : null);
    return trouve && trouve.score >= 0.5 ? trouve.point : null;
  } catch {
    return null;
  }
}
