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
