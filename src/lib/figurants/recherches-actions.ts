"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentProfile } from "@/lib/auth/session";
import { RECHERCHES_MAX, memeRecherche, nomRecherche, requeteAGarder } from "./recherches-regles";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Garde la recherche en cours sous un nom, pour le compte connecté (jamais pour un autre).
export async function enregistrerRecherche(nom: string, adresse: string): Promise<{ error?: string }> {
  const profile = await getCurrentProfile();
  if (!profile) return { error: "Non autorisé." };
  const propre = nomRecherche(typeof nom === "string" ? nom : "");
  if (!propre) return { error: "Donne un nom à cette recherche." };
  const requete = requeteAGarder(typeof adresse === "string" ? adresse : "");
  if (!requete) return { error: "Il n'y a aucun critère à garder : lance d'abord une recherche." };
  const supabase = createAdminClient();
  const { data: existantes, error: lecture } = await supabase.from("recherches_enregistrees").select("id, nom, requete").eq("profile_id", profile.id);
  if (lecture) return { error: "La recherche n'a pas pu être gardée." };
  if ((existantes ?? []).some((r) => memeRecherche(r.requete, requete))) return { error: "Tu as déjà gardé cette recherche." };
  if ((existantes ?? []).some((r) => r.nom.toLocaleLowerCase("fr-FR") === propre.toLocaleLowerCase("fr-FR"))) {
    return { error: `Tu as déjà une recherche « ${propre} » : choisis un autre nom.` };
  }
  if ((existantes ?? []).length >= RECHERCHES_MAX) return { error: `${RECHERCHES_MAX} recherches gardées au maximum : supprimes-en une d'abord.` };
  const { error } = await supabase.from("recherches_enregistrees").insert({ profile_id: profile.id, nom: propre, requete });
  if (error) return { error: "La recherche n'a pas pu être gardée." };
  revalidatePath("/figurants");
  return {};
}

export async function supprimerRecherche(id: string): Promise<{ error?: string }> {
  const profile = await getCurrentProfile();
  if (!profile) return { error: "Non autorisé." };
  if (typeof id !== "string" || !UUID.test(id)) return { error: "Recherche introuvable." };
  // Le compte ne supprime que ses propres recherches.
  const { error } = await createAdminClient().from("recherches_enregistrees").delete().eq("id", id).eq("profile_id", profile.id);
  if (error) return { error: "La recherche n'a pas pu être supprimée." };
  revalidatePath("/figurants");
  return {};
}
