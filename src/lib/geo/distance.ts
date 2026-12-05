// Calculs de distance entre deux points GPS (utilisables côté serveur comme côté navigateur).

export type Point = { lat: number; lng: number };

const RAYON_TERRE_KM = 6371;

function rad(deg: number): number {
  return (deg * Math.PI) / 180;
}

// Distance « à vol d'oiseau » en km (formule de haversine).
export function distanceKm(a: Point, b: Point): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * RAYON_TERRE_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function pointValide(lat: unknown, lng: unknown): Point | null {
  if (typeof lat !== "number" || typeof lng !== "number" || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

// « 132 km » ; sous 10 km une décimale n'apporte rien : « 8 km ».
export function formatKm(km: number): string {
  return `${Math.round(km)} km`;
}

export type AlerteDistance = { km: number; rayonKm: number };

// Alerte « trop loin du décor » : seulement si l'annonce cible un lieu, que les deux positions sont connues et que
// la distance dépasse le rayon. Profil sans position connue : pas d'alerte (on ne devine pas).
export function alerteDistance(
  decor: Point | null,
  rayonKm: number,
  profil: Point | null
): AlerteDistance | null {
  if (!decor || !profil) return null;
  const km = distanceKm(decor, profil);
  return km > rayonKm ? { km, rayonKm } : null;
}
