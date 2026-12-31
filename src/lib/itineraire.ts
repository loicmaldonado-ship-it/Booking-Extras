// « 📍 Itinéraire » (31/12/2026) : le lieu de rendez-vous ouvert dans l'application de cartes du téléphone. Plans sur les
// appareils Apple, Google Maps ailleurs. Rien n'est envoyé tant que la personne ne touche pas le bouton.
export function lienItineraire(lieu: string, userAgent: string | null): string {
  const q = encodeURIComponent(lieu.trim().replace(/\s+/g, " "));
  return /iPhone|iPad|iPod|Macintosh/.test(userAgent ?? "") ? `https://maps.apple.com/?q=${q}` : `https://www.google.com/maps/search/?api=1&query=${q}`;
}
