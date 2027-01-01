import "server-only";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { staffAttemptKeys, trustedAuthIp } from "@/lib/candidats/auth-attempt-keys";

type Usage = "connexion" | "oubli";
export type EtatLimite = "ok" | "limite" | "indisponible";

export const MESSAGE_LIMITE_CONNEXION =
  "Trop d'essais ratés. Attends 15 minutes, ou utilise « Mot de passe oublié ? » sur la page de connexion.";
export const MESSAGE_LIMITE_OUBLI = "Trop de demandes en peu de temps. Regarde tes mails, ou réessaie dans 15 minutes.";
export const MESSAGE_CONNEXION_INDISPONIBLE = "Connexion momentanément indisponible. Réessaie dans un instant.";

async function cles(usage: Usage, email: string) {
  const secret = process.env.AUTH_RATE_LIMIT_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret || email.length > 254) return null;
  const ip = trustedAuthIp(await headers(), process.env.VERCEL === "1");
  return staffAttemptKeys(usage, email, ip, secret);
}

/** Compte une tentative AVANT de vérifier le mot de passe. Sans réponse claire de la base, la tentative est refusée. */
export async function consommerLimiteEquipe(usage: Usage, email: string): Promise<EtatLimite> {
  try {
    const parametres = await cles(usage, email);
    if (!parametres) return "indisponible";
    const { data, error } = await createAdminClient().rpc("consommer_limite_equipe", { p_usage: usage, ...parametres });
    if (error) return "indisponible";
    return data === true ? "ok" : "limite";
  } catch {
    return "indisponible";
  }
}

/** Connexion réussie : l'essai est rendu. Une panne ici ne doit jamais empêcher d'entrer. */
export async function rendreLimiteEquipe(email: string): Promise<void> {
  try {
    const parametres = await cles("connexion", email);
    if (parametres) await createAdminClient().rpc("rendre_limite_equipe", parametres);
  } catch {
    // Au pire, cet essai reste compté pendant 15 minutes.
  }
}
