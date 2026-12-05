import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

// Candidature à deux (couple) : envoyer la candidature en booking envoie aussi le ou la partenaire, dans la même
// journée. Appelé APRÈS la vérification que ces candidatures appartiennent bien au projet.
// Rend : partenaire par candidature (les candidatures sans partenaire sont absentes).
export async function partenairesDesCandidatures(candidatureIds: string[]): Promise<Map<string, string>> {
  const ids = Array.from(new Set(candidatureIds.filter(Boolean)));
  const resultat = new Map<string, string>();
  const supabase = createAdminClient();
  for (let i = 0; i < ids.length; i += 150) {
    const { data, error } = await supabase
      .from("candidature_partenaires")
      .select("candidature_id, figurant_id")
      .in("candidature_id", ids.slice(i, i + 150));
    if (error) throw new Error("Impossible de lire les partenaires des candidatures.");
    for (const l of data ?? []) resultat.set(l.candidature_id, l.figurant_id);
  }
  return resultat;
}
