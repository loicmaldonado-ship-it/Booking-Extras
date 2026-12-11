"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentProfile } from "@/lib/auth/session";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// « Ce n'est pas elle » : ce profil n'est plus signalé comme homonyme de cette fiche.
export async function ecarterHomonyme(ficheId: string, profilId: string): Promise<{ error?: string }> {
  if (!UUID.test(ficheId) || !UUID.test(profilId)) return { error: "Fiche introuvable." };
  if (!(await getCurrentProfile())) return { error: "Session expirée : reconnecte-toi." };
  // Les deux fiches doivent être visibles de la personne connectée (mêmes règles que partout ailleurs).
  const session = await createServerSupabaseClient();
  const { data: visibles } = await session.from("figurants").select("id, est_comedien, homonymes_ecartes").in("id", [ficheId, profilId]);
  const fiche = (visibles ?? []).find((f) => f.id === ficheId) as
    | { id: string; est_comedien: boolean | null; homonymes_ecartes: string[] | null }
    | undefined;
  // Seule une fiche de rôle sans compte (privée à son équipe) porte cette liste.
  if (!fiche || !fiche.est_comedien || (visibles ?? []).length !== 2) return { error: "Fiche introuvable." };
  const ecartes = Array.from(new Set([...(fiche.homonymes_ecartes ?? []), profilId]));
  const { error } = await createAdminClient().from("figurants").update({ homonymes_ecartes: ecartes }).eq("id", ficheId);
  if (error) return { error: "Rien n'a été enregistré. Réessaie." };
  revalidatePath("/casting");
  return {};
}

// « C'est la même personne » : la fiche de rôle sans compte est fondue dans le profil avec compte. La base revérifie
// tout (cheffe, fiche de son équipe, même nom) et fait l'ensemble d'un seul tenant (fusionner_fiche_role).
export async function fusionnerHomonyme(ficheId: string, profilId: string): Promise<{ error?: string }> {
  if (!UUID.test(ficheId) || !UUID.test(profilId)) return { error: "Fiche introuvable." };
  const profile = await getCurrentProfile();
  if (!profile) return { error: "Session expirée : reconnecte-toi." };
  if (!profile.isOwner && profile.role !== "chef") return { error: "La fusion est réservée aux chef·fes de casting." };
  const { error } = await (await createServerSupabaseClient()).rpc("fusionner_fiche_role", { p_fiche: ficheId, p_profil: profilId });
  if (error) {
    if (error.code === "23505") {
      return { error: "Fusion impossible : ce profil est déjà au même endroit que la fiche (même rôle, par exemple). Retire d'abord l'un des deux. Rien n'a été changé." };
    }
    return { error: `Rien n'a été changé : ${error.message}` };
  }
  revalidatePath("/casting");
  revalidatePath("/figurants");
  revalidatePath(`/figurants/${profilId}`);
  return {};
}
