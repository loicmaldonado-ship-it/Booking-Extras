// Les actions groupées de Bookings refusent une sélection de plus de 150 lignes (garde-fou côté serveur, et limite
// de taille d'une requête). Sur une journée de 300 personnes, « tout sélectionner » puis une action échouait avec
// « 150 bookings maximum ». Côté écran, on envoie donc la sélection par paquets de 150, l'un après l'autre.
export const PAQUET_SELECTION = 150;

export function paquets<T>(items: T[], taille = PAQUET_SELECTION): T[][] {
  const lots: T[][] = [];
  for (let i = 0; i < items.length; i += taille) lots.push(items.slice(i, i + taille));
  return lots;
}
