import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { AnnonceDate } from "./dates";
import type { AnnonceQuestion } from "./questions";
import type { AnnonceProfil } from "./profils-types";

export async function getAnnonceDates(annonceId: string): Promise<AnnonceDate[]> {
  const supabase = createAdminClient();
  const { data } = await supabase
    .from("annonce_dates")
    .select("id, annonce_id, date")
    .eq("annonce_id", annonceId)
    .order("date");
  return data ?? [];
}

export async function getAnnonceQuestions(annonceId: string): Promise<AnnonceQuestion[]> {
  const supabase = createAdminClient();
  const { data } = await supabase
    .from("annonce_questions")
    .select("id, annonce_id, label, ordre, avec_precision, ouverte")
    .eq("annonce_id", annonceId)
    .order("ordre");
  return data ?? [];
}

export async function getAnnonceProfils(annonceId: string): Promise<AnnonceProfil[]> {
  const { data } = await createAdminClient()
    .from("annonce_profils")
    .select("id, annonce_id, nom, a_deux, ordre")
    .eq("annonce_id", annonceId)
    .order("ordre")
    .order("created_at");
  return data ?? [];
}
