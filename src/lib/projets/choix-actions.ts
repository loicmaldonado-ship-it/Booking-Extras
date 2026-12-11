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

// Fenêtre « + Ajouter un profil depuis la base » d'un rôle (11/12/2026) : les autres rôles du même projet où chaque
// profil est déjà, pour l'écrire sous son nom (« Déjà dans : … »). Le profil reste ajoutable : un rôle n'exclut pas
// les autres. Chargé à l'ouverture de la fenêtre, une seule requête pour tout le projet.
export async function autresRolesDuProjet(roleId: string): Promise<{ roles: Record<string, string[]> }> {
  const profile = await getCurrentProfile();
  if (!profile || !roleId) return { roles: {} };
  const admin = createAdminClient();
  const { data: role } = await admin.from("casting_roles").select("projet_id").eq("id", roleId).maybeSingle();
  if (!role) return { roles: {} };
  const accessibles = await getAccessibleProjetIds(profile);
  if (accessibles !== null && !accessibles.includes(role.projet_id)) return { roles: {} };
  const { data } = await admin
    .from("casting_entries")
    .select("figurant_id, casting_roles!inner(nom, projet_id)")
    .eq("casting_roles.projet_id", role.projet_id)
    .neq("role_id", roleId)
    .limit(5000)
    .returns<{ figurant_id: string; casting_roles: { nom: string } | null }[]>();
  const roles: Record<string, string[]> = {};
  for (const e of data ?? []) {
    const nom = e.casting_roles?.nom;
    if (!nom) continue;
    const liste = (roles[e.figurant_id] ??= []);
    if (!liste.includes(nom)) liste.push(nom);
  }
  for (const liste of Object.values(roles)) liste.sort((a, b) => a.localeCompare(b, "fr"));
  return { roles };
}
