import { NextResponse, type NextRequest } from "next/server";
import { getAccessibleProjetIds, getCurrentProfile } from "@/lib/auth/session";
import { isOwner } from "@/lib/auth/owner";

const UUID = /^[0-9a-f-]{36}$/i;

// Lien des notifications « X a envoyé sa vidéo » (11/12/2026) : bascule sur le projet de l'envoi (s'il est accessible)
// puis ouvre le Casting sur la carte de la personne (?profil=…), au lieu de la page Casting en général.
export async function GET(request: NextRequest) {
  const profil = request.nextUrl.searchParams.get("profil") ?? "";
  const projet = request.nextUrl.searchParams.get("projet") ?? "";
  // &role=… (avis du réal) : la personne peut être dans plusieurs rôles, on vise la carte de celui-là.
  const role = request.nextUrl.searchParams.get("role") ?? "";
  const cible = new URL(UUID.test(profil) ? `/casting?profil=${profil}${UUID.test(role) ? `&role=${role}` : ""}` : "/casting", request.url);
  const reponse = NextResponse.redirect(cible);
  const moi = await getCurrentProfile();
  if (!moi) return NextResponse.redirect(new URL("/login?next=%2Fcasting", request.url));
  if (UUID.test(projet)) {
    const accessibles = isOwner(moi) ? null : await getAccessibleProjetIds(moi);
    if (accessibles === null || accessibles.includes(projet)) {
      reponse.cookies.set("current_projet_id", projet, { path: "/", maxAge: 60 * 60 * 24 * 30 });
    }
  }
  return reponse;
}
