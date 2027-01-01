import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  consommerLimiteEquipe,
  rendreLimiteEquipe,
  MESSAGE_CONNEXION_INDISPONIBLE,
  MESSAGE_LIMITE_CONNEXION,
} from "@/lib/auth/limite-equipe";
import { SESSION_STARTED_AT_COOKIE, SESSION_MAX_AGE_SECONDS } from "@/lib/auth/session-timeout";

// Reconnexion « sur place » : la session de l'équipe est coupée au bout d'1 h. Plutôt que de renvoyer vers /login
// (et de faire perdre ce qui est en cours de saisie), la page reste ouverte et demande seulement le mot de passe.
// Route (et non action serveur) : une action serveur part vers la page courante, que le middleware refuse dès que la
// session est expirée. Même contrôle que la page de connexion : le mot de passe est toujours exigé.
export async function POST(request: NextRequest) {
  const origine = request.headers.get("origin");
  if (origine && origine !== request.nextUrl.origin) {
    return NextResponse.json({ error: "Requête refusée." }, { status: 403 });
  }
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return NextResponse.json({ error: "Requête invalide." }, { status: 415 });
  }
  const corps = (await request.json().catch(() => null)) as { email?: unknown; password?: unknown } | null;
  const email = typeof corps?.email === "string" ? corps.email.trim() : "";
  const password = typeof corps?.password === "string" ? corps.password : "";
  if (!email || !password) {
    return NextResponse.json({ error: "Email et mot de passe requis." }, { status: 400 });
  }

  // Même compteur que la page de connexion : passer par ici ne donne pas d'essais en plus.
  const limite = await consommerLimiteEquipe("connexion", email);
  if (limite === "limite") return NextResponse.json({ error: MESSAGE_LIMITE_CONNEXION }, { status: 429 });
  if (limite !== "ok") return NextResponse.json({ error: MESSAGE_CONNEXION_INDISPONIBLE }, { status: 503 });

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    return NextResponse.json({ error: "Email ou mot de passe incorrect." }, { status: 401 });
  }
  await rendreLimiteEquipe(email);

  const debut = Date.now();
  const cookieStore = await cookies();
  cookieStore.set(SESSION_STARTED_AT_COOKIE, debut.toString(), {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
  return NextResponse.json({ ok: true, debut }, { headers: { "Cache-Control": "no-store" } });
}
