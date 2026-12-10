// Chemins des vidéos du bac d'une journée de présentiel, dans le stockage privé « casting-presentiel-bac ».
export const BUCKET_BAC = "casting-presentiel-bac";
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

export function prefixeBac(journeeId: string): string {
  return `${journeeId}/`;
}

export function cheminBacValide(path: unknown, journeeId: string): boolean {
  if (typeof path !== "string") return false;
  const prefixe = prefixeBac(journeeId);
  return path.startsWith(prefixe) && new RegExp(`^${UUID}\\.mp4$`, "i").test(path.slice(prefixe.length));
}
