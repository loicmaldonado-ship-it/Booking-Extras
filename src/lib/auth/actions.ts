"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { SESSION_STARTED_AT_COOKIE, SESSION_MAX_AGE_SECONDS } from "@/lib/auth/session-timeout";
import { safeNextPath } from "@/lib/auth/safe-next";
import {
  consommerLimiteEquipe,
  rendreLimiteEquipe,
  MESSAGE_CONNEXION_INDISPONIBLE,
  MESSAGE_LIMITE_CONNEXION,
  MESSAGE_LIMITE_OUBLI,
} from "@/lib/auth/limite-equipe";

export async function signIn(_prevState: unknown, formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const next = String(formData.get("next") ?? "/");

  if (!email || !password) {
    return { error: "Email et mot de passe requis." };
  }

  const limite = await consommerLimiteEquipe("connexion", email);
  if (limite !== "ok") {
    return { error: limite === "limite" ? MESSAGE_LIMITE_CONNEXION : MESSAGE_CONNEXION_INDISPONIBLE };
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    return { error: "Email ou mot de passe incorrect." };
  }
  await rendreLimiteEquipe(email);

  // Marque le début de session pour la déconnexion forcée au bout d'1h
  // (voir middleware.ts) — indépendant du rafraîchissement silencieux du
  // token Supabase, qui sinon garderait la session ouverte indéfiniment.
  const cookieStore = await cookies();
  cookieStore.set(SESSION_STARTED_AT_COOKIE, Date.now().toString(), {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });

  redirect(safeNextPath(next));
}

// Toujours le même message de succès, que l'email existe ou non côté
// Supabase Auth — ne jamais laisser deviner quels emails ont un compte.
export async function requestPasswordReset(_prevState: unknown, formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  if (!email) return { error: "Email requis." };

  // Compté que le compte existe ou non : ce refus ne révèle donc rien sur l'adresse.
  const limite = await consommerLimiteEquipe("oubli", email);
  if (limite !== "ok") {
    return { error: limite === "limite" ? MESSAGE_LIMITE_OUBLI : MESSAGE_CONNEXION_INDISPONIBLE };
  }

  const supabase = await createServerSupabaseClient();
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  // Passe par /auth/confirm (échange du code PKCE côté serveur) plutôt que
  // directement vers la page du formulaire — voir route.ts pour le détail.
  await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${siteUrl}/auth/confirm`,
  });

  return { success: true };
}

export async function signOut() {
  try {
    const supabase = await createServerSupabaseClient();
    const { error } = await supabase.auth.signOut();
    if (error) return { error: "La déconnexion a échoué. Veuillez réessayer." };
  } catch {
    return { error: "La déconnexion a échoué. Veuillez réessayer." };
  }
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_STARTED_AT_COOKIE);
  redirect("/login");
}
