"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentProfile } from "@/lib/auth/session";
import { PHRASES_DEPART, phrasesPropres } from "./reponses-pretes-regles";

// Les phrases de la personne connectée (celles de départ tant qu'elle n'a rien changé). Lues à l'ouverture de la bulle.
export async function lireReponsesPretes(): Promise<string[]> {
  const profile = await getCurrentProfile();
  if (!profile) return [];
  const { data } = await createAdminClient().from("reponses_pretes").select("phrases").eq("profile_id", profile.id).maybeSingle<{ phrases: string[] }>();
  return data ? data.phrases : PHRASES_DEPART;
}

export async function enregistrerReponsesPretes(phrases: string[]): Promise<{ error?: string; phrases?: string[] }> {
  const profile = await getCurrentProfile();
  if (!profile) return { error: "Non connecté·e." };
  const propres = phrasesPropres(phrases);
  const { error } = await createAdminClient()
    .from("reponses_pretes")
    .upsert({ profile_id: profile.id, phrases: propres, updated_at: new Date().toISOString() });
  return error ? { error: "Tes phrases n'ont pas pu être enregistrées. Réessaie." } : { phrases: propres };
}
