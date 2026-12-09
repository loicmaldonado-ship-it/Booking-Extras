"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentProfile } from "@/lib/auth/session";
import { isOwner } from "@/lib/auth/owner";
import type { Agent } from "./types";

function str(fd: FormData, key: string): string | null {
  const v = fd.get(key);
  if (typeof v !== "string" || v.trim() === "") return null;
  return v.trim();
}

// Site de l'agence : http(s) seulement ; « agence.fr » devient « https://agence.fr ».
function siteWeb(fd: FormData): string | null {
  const brut = str(fd, "site_web");
  if (!brut) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(brut) ? brut : `https://${brut}`);
    return ["http:", "https:"].includes(u.protocol) && u.hostname.includes(".") ? u.toString() : null;
  } catch {
    return null;
  }
}

function assistant(fd: FormData) {
  return {
    site_web: siteWeb(fd),
    assistant_nom: str(fd, "assistant_nom"),
    assistant_email: str(fd, "assistant_email")?.toLowerCase() ?? null,
    assistant_telephone: str(fd, "assistant_telephone"),
  };
}

// Names and emails are literal values, never SQL LIKE patterns.
function literalLike(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

async function ownerAccessError(): Promise<string | null> {
  const profile = await getCurrentProfile();
  if (!isOwner(profile)) return "Réservé au compte propriétaire.";
  return null;
}

// Autocomplete depuis une fiche/carte casting — ouvert à toute l'équipe
// (mêmes infos déjà visibles là où l'agent est saisi), contrairement à la
// gestion complète de la base (liste, édition, suppression) réservée à
// l'admin. Ne renvoie rien pour une requête trop courte, pour ne jamais
// exposer toute la base par une recherche vide.
export async function searchAgents(query: string): Promise<Agent[]> {
  if (!(await getCurrentProfile())) return [];
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const supabase = createAdminClient();
  const { data } = await supabase
    .from("agents")
    .select("*")
    .ilike("nom", `%${literalLike(trimmed)}%`)
    .order("nom")
    .limit(8)
    .returns<Agent[]>();
  return data ?? [];
}

// Répertoire des agents (Casting → 🤝 Agents → 📒 Répertoire) : consultable et modifiable par toute l'équipe
// (demande de Loïc, 09/12/2026 : Mathieu et Jodie aussi) ; seule la suppression reste au compte propriétaire.
// Le répertoire est commun à toutes les équipes de l'appli : le lire suffit d'être connecté·e, le modifier demande
// un compte propriétaire (Loïc, Mathieu) : « accès complet » existe aussi dans d'autres équipes, et un compte d'une autre
// équipe ne doit pas pouvoir changer l'email d'un agent ou de son assistant·e pour détourner les copies des mails Casting.
async function staffAccessError(): Promise<string | null> {
  return (await getCurrentProfile()) ? null : "Non autorisé.";
}
async function editionAccessError(): Promise<string | null> {
  return isOwner(await getCurrentProfile()) ? null : "Modification réservée aux comptes propriétaires.";
}

export async function listAgents(): Promise<Agent[]> {
  const accessError = await staffAccessError();
  if (accessError) return [];

  const supabase = createAdminClient();
  const { data } = await supabase.from("agents").select("*").order("nom").returns<Agent[]>();
  return data ?? [];
}

export async function createAgent(
  _prevState: unknown,
  formData: FormData
): Promise<{ error?: string; success?: true }> {
  const accessError = await editionAccessError();
  if (accessError) return { error: accessError };

  const nom = str(formData, "nom");
  if (!nom) return { error: "Le nom est obligatoire." };

  const supabase = createAdminClient();
  const { error } = await supabase.from("agents").insert({
    nom,
    agence: str(formData, "agence"),
    email: str(formData, "email")?.toLowerCase() ?? null,
    telephone: str(formData, "telephone"),
    ...assistant(formData),
  });
  if (error) return { error: error.message };

  revalidatePath("/casting/agents");
  return { success: true };
}

export async function updateAgent(id: string, formData: FormData): Promise<{ error?: string; success?: true }> {
  const accessError = await editionAccessError();
  if (accessError) return { error: accessError };

  const nom = str(formData, "nom");
  if (!nom) return { error: "Le nom est obligatoire." };

  const supabase = createAdminClient();
  const { error } = await supabase
    .from("agents")
    .update({
      nom,
      agence: str(formData, "agence"),
      email: str(formData, "email")?.toLowerCase() ?? null,
      telephone: str(formData, "telephone"),
      ...assistant(formData),
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) return { error: error.message };

  revalidatePath("/casting/agents");
  return { success: true };
}

export async function deleteAgent(id: string) {
  const accessError = await ownerAccessError();
  if (accessError) return { error: accessError };

  const supabase = createAdminClient();
  const { error } = await supabase.from("agents").delete().eq("id", id);
  if (error) return { error: "L'agent n'a pas pu être supprimé." };
  revalidatePath("/casting/agents");
  return { success: true as const };
}
