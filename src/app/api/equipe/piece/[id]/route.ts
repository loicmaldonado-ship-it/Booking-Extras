import { NextResponse } from "next/server";
import { adressePieceEquipe } from "@/lib/equipe-fil/actions";

export const dynamic = "force-dynamic";

// Vocal ou image d'un message du chat d'équipe. L'espace de stockage est privé : le serveur vérifie que la personne
// connectée voit le fil du message, puis renvoie vers une adresse signée valable une heure. Le navigateur garde ce
// renvoi 50 minutes pour lui seul : une image déjà vue ne redemande rien au serveur.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const adresse = await adressePieceEquipe(id);
  if (!adresse) return new Response("Fichier introuvable.", { status: 404, headers: { "Cache-Control": "private, no-store" } });
  return NextResponse.redirect(adresse, {
    status: 302,
    headers: { "Cache-Control": "private, max-age=3000", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex, nofollow" },
  });
}
