"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { getAccessibleProjetIds, getCurrentProfile, idsOrNone } from "@/lib/auth/session";
import { getCurrentProjetId } from "@/lib/projet-context";

// Projets en cours (non archivés) accessibles à la personne connectée, pour « 🎬 Envoyer en casting » depuis une fiche :
// le projet sur lequel on travaille en premier, puis les autres par ordre alphabétique. Chargé au clic seulement.
export async function projetsPourEnvoi(): Promise<{ error?: string; projets?: { id: string; nom: string }[] }> {
  const profile = await getCurrentProfile();
  if (!profile) return { error: "Non connecté·e." };
  const [accessibles, courant] = await Promise.all([getAccessibleProjetIds(profile), getCurrentProjetId()]);
  let requete = createAdminClient().from("projets").select("id, nom").eq("archive", false).order("nom");
  if (accessibles !== null) requete = requete.in("id", idsOrNone(accessibles));
  const { data, error } = await requete;
  if (error) return { error: "Impossible de charger les projets." };
  const projets = data ?? [];
  const i = courant ? projets.findIndex((p) => p.id === courant) : -1;
  if (i > 0) projets.unshift(...projets.splice(i, 1));
  return { projets };
}

// Trace sur la fiche : les castings (projets en cours accessibles) où ce profil a déjà été envoyé, avec le rôle.
export async function castingsDuProfil(
  figurantId: string
): Promise<{ envois: { projet: string; role: string; categorie: string | null }[] }> {
  const profile = await getCurrentProfile();
  if (!profile || !figurantId) return { envois: [] };
  const accessibles = await getAccessibleProjetIds(profile);
  let requete = createAdminClient()
    .from("casting_entries")
    .select("projets!inner(nom, archive), casting_roles(nom, categorie_cachet)")
    .eq("figurant_id", figurantId)
    .eq("projets.archive", false)
    .order("created_at", { ascending: false })
    .limit(20);
  if (accessibles !== null) requete = requete.in("projet_id", idsOrNone(accessibles));
  const { data } = await requete.returns<
    { projets: { nom: string } | null; casting_roles: { nom: string; categorie_cachet: string | null } | null }[]
  >();
  return {
    envois: (data ?? []).map((e) => ({ projet: e.projets?.nom ?? "", role: e.casting_roles?.nom ?? "", categorie: e.casting_roles?.categorie_cachet ?? null })),
  };
}
