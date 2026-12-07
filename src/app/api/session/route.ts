import { NextResponse, type NextRequest } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";

// Sonde de session : ne renvoie rien. Le middleware vérifie la session avant d'arriver ici ; si elle est expirée il
// répond par une redirection vers /login, que la page détecte pour proposer la reconnexion sur place.
// La sonde ne compte PAS comme une activité : un onglet ouvert sans personne devant expire au bout d'1 h.
export function GET() {
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}

// Activité réelle (clic, frappe, défilement) signalée par la page : la session reste ouverte tant que la dernière
// activité date de moins d'1 h (migration 20261207000005_session_inactivite).
export async function POST(request: NextRequest) {
  const origine = request.headers.get("origin");
  if (origine && origine !== request.nextUrl.origin) {
    return NextResponse.json({ error: "Requête refusée." }, { status: 403 });
  }
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc("marquer_activite_staff");
  // Erreur technique : 503, la page ne conclut pas à une session expirée (elle réessaiera). Session coupée : 401.
  if (error) return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  if (data !== true) return new Response(null, { status: 401, headers: { "Cache-Control": "no-store" } });
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
