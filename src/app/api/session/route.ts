// Sonde de session : ne renvoie rien. Le middleware vérifie la session avant d'arriver ici ; si elle est expirée il
// répond par une redirection vers /login, que la page détecte pour proposer la reconnexion sur place.
export function GET() {
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
