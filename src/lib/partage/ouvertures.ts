import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Ouverture } from "@/lib/casting/casting-plus-regles";

// Qui a ouvert les liens réal d'un projet (30/12/2026) : le suivi existait sur la page Partage, il est rappelé dans le
// Casting, à côté du lien. Clé : la catégorie du lien (« role », « silhouette », « doublure ») ou « tout ».
// Appelé APRÈS la vérification de l'accès au projet. En cas d'erreur de lecture : rien (le Casting s'affiche).
export async function ouverturesLiensCasting(projetId: string): Promise<Record<string, Ouverture[]>> {
  const resultat: Record<string, Ouverture[]> = {};
  if (!projetId) return resultat;
  const supabase = createAdminClient();
  const { data: liens, error } = await supabase.from("partage_liens").select("id, categorie").eq("projet_id", projetId).eq("type", "casting").limit(20);
  if (error || !liens || liens.length === 0) return resultat;
  const { data: visites, error: visitesError } = await supabase
    .from("partage_visites")
    .select("lien_id, prenom, role, derniere_vue")
    .in("lien_id", liens.map((l) => l.id))
    .order("derniere_vue", { ascending: false })
    .limit(200);
  if (visitesError) return resultat;
  const cleParLien = new Map(liens.map((l) => [l.id as string, (l.categorie as string | null) ?? "tout"]));
  for (const v of visites ?? []) {
    const cle = cleParLien.get(v.lien_id as string);
    if (!cle) continue;
    (resultat[cle] ??= []).push({ prenom: v.prenom as string, role: (v.role as string) ?? "", derniereVue: v.derniere_vue as string });
  }
  return resultat;
}
