"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentProfile } from "@/lib/auth/session";
import { isOwner } from "@/lib/auth/owner";
import { findOrInviteProfile } from "@/lib/auth/invite";

async function requireOwner() {
  const profile = await getCurrentProfile();
  if (!isOwner(profile)) throw new Error("Réservé au compte propriétaire.");
  return profile!;
}

// Crée un compte chef·fe indépendant (base Figurants commune, projets
// privés) — réservé au compte propriétaire, pour éviter qu'une chef·fe en
// invite une autre sans validation. Distinct d'inviteAssistant (par projet,
// ouvert à toute chef·fe) : voir src/lib/equipe/actions.ts.
export async function inviteChef(_prevState: unknown, formData: FormData) {
  await requireOwner();

  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!email) return { error: "Email obligatoire." };

  const { id: profileId, invited, error } = await findOrInviteProfile(email);
  if (!profileId) return { error };

  const admin = createAdminClient();
  const { error: updateError } = await admin.from("profiles").update({ role: "chef" }).eq("id", profileId);
  if (updateError) return { error: updateError.message };

  revalidatePath("/admin");
  return { success: true, invited };
}

// Bloque la connexion d'une cheffe sans rien supprimer (projets, historique
// intacts) — via le bannissement natif de Supabase Auth plutôt qu'un
// champ maison, pour ne pas réinventer une règle de sécurité.
export async function revokeChefAccess(chefId: string) {
  await requireOwner();
  const admin = createAdminClient();
  const { error } = await admin.auth.admin.updateUserById(chefId, { ban_duration: "876000h" });
  if (error) return { error: error.message };

  revalidatePath("/admin");
  return { success: true as const };
}

export async function restoreChefAccess(chefId: string) {
  await requireOwner();
  const admin = createAdminClient();
  const { error } = await admin.auth.admin.updateUserById(chefId, { ban_duration: "none" });
  if (error) return { error: error.message };

  revalidatePath("/admin");
  return { success: true as const };
}

// Appelle directement inviteUserByEmail plutôt que findOrInviteProfile :
// celle-ci retombe silencieusement sur le compte existant (via listUsers)
// dès que l'invitation initiale échoue, ce qui masquerait un renvoi qui n'a
// en réalité rien envoyé. Ici on veut l'erreur brute si l'email n'est
// effectivement pas reparti (ex. la personne s'est déjà connectée une
// fois — Supabase refuse alors de renvoyer une invitation).
export async function resendChefInvite(chefId: string) {
  await requireOwner();
  const admin = createAdminClient();
  const { data: chef } = await admin.from("profiles").select("email").eq("id", chefId).single();
  if (!chef?.email) return { error: "Email introuvable pour ce compte." };

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const { error } = await admin.auth.admin.inviteUserByEmail(chef.email, {
    redirectTo: `${siteUrl}/auth/invite`,
  });
  if (error) return { error: error.message };

  revalidatePath("/admin");
  return { success: true as const };
}

// Rattache une cheffe à l'équipe du compte propriétaire connecté (09/12/2026) : elle partage alors le répertoire
// des agents, les comédien·nes privé·es et les modèles de messages de l'équipe. Réservé aux propriétaires ; passe
// par le serveur car comedien_pool_id est un champ protégé de profiles.
export async function rattacherAMonEquipe(chefId: string, rattacher: boolean) {
  const moi = await requireOwner();
  if (chefId === moi.id) return { error: "C'est ton propre compte." };
  const admin = createAdminClient();
  const { data: cible } = await admin.from("profiles").select("id, role, is_owner, comedien_pool_id").eq("id", chefId).maybeSingle();
  if (!cible || cible.role !== "chef" || cible.is_owner) return { error: "Compte cheffe introuvable." };
  const equipe = moi.comedienPoolId ?? moi.id;
  // Ce qu'elle avait rangé dans sa propre équipe (comédien·nes privé·es, agents, modèles de messages et de questions,
  // modèles de mail aux agents) rejoint d'abord l'équipe : sinon plus personne ne peut s'en servir, pas même elle (09/12,
  // fiches ajoutées par Jodie avant son rattachement). Seulement si elle était dans sa propre équipe, jamais celle
  // d'une autre cheffe. Le barème, propre à chaque équipe, n'est pas déplacé.
  if (rattacher && !cible.comedien_pool_id && equipe !== cible.id) {
    const deplacements = await Promise.all([
      admin.from("figurants").update({ comedien_pool_id: equipe }).eq("comedien_pool_id", cible.id),
      admin.from("agents").update({ equipe_id: equipe }).eq("equipe_id", cible.id),
      admin.from("message_templates").update({ equipe_id: equipe }).eq("equipe_id", cible.id),
      admin.from("question_templates").update({ equipe_id: equipe }).eq("equipe_id", cible.id),
      admin.from("casting_agents_modeles").update({ equipe_id: equipe }).eq("equipe_id", cible.id),
    ]);
    if (deplacements.some((d) => d.error)) {
      return { error: "Sa base n'a pas pu rejoindre l'équipe en entier : son compte n'est pas encore rattaché, réessaie." };
    }
  }
  const { error } = await admin.from("profiles").update({ comedien_pool_id: rattacher ? equipe : null }).eq("id", chefId);
  if (error) return { error: "Le rattachement n'a pas pu être enregistré." };
  revalidatePath("/admin");
  return { success: true as const };
}
