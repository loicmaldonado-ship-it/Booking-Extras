"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { isOwner } from "@/lib/auth/owner";
import { equipeAgents } from "./equipe";
import type { Agent } from "./types";

// Répertoire des agents PAR ÉQUIPE (09/12/2026) : chaque équipe a le sien, invisible des autres. Toute l'équipe
// consulte, ajoute et modifie ; supprimer est réservé aux cheffes et aux comptes propriétaires.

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

function champs(fd: FormData) {
  return {
    agence: str(fd, "agence"),
    email: str(fd, "email")?.toLowerCase() ?? null,
    telephone: str(fd, "telephone"),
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

// Autocomplete depuis une fiche/carte casting : les agents de l'équipe seulement. Rien pour une requête trop courte.
export async function searchAgents(query: string): Promise<Agent[]> {
  const { lecture } = await equipeAgents();
  if (lecture.length === 0) return [];
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const { data } = await createAdminClient()
    .from("agents")
    .select("*")
    .in("equipe_id", lecture)
    .ilike("nom", `%${literalLike(trimmed)}%`)
    .order("nom")
    .limit(8)
    .returns<Agent[]>();
  return data ?? [];
}

export async function listAgents(): Promise<Agent[]> {
  const { lecture } = await equipeAgents();
  if (lecture.length === 0) return [];
  const { data } = await createAdminClient().from("agents").select("*").in("equipe_id", lecture).order("nom").returns<Agent[]>();
  return data ?? [];
}

export async function createAgent(_prevState: unknown, formData: FormData): Promise<{ error?: string; success?: true }> {
  const { ecriture } = await equipeAgents();
  if (!ecriture) return { error: "Non autorisé." };
  const nom = str(formData, "nom");
  if (!nom) return { error: "Le nom est obligatoire." };

  const { error } = await createAdminClient().from("agents").insert({ nom, ...champs(formData), equipe_id: ecriture });
  if (error) return { error: "L'agent n'a pas pu être ajouté." };
  revalidatePath("/casting/agents");
  return { success: true };
}

export async function updateAgent(id: string, formData: FormData): Promise<{ error?: string; success?: true }> {
  const { lecture } = await equipeAgents();
  if (lecture.length === 0) return { error: "Non autorisé." };
  const nom = str(formData, "nom");
  if (!nom) return { error: "Le nom est obligatoire." };

  const { data, error } = await createAdminClient()
    .from("agents")
    .update({ nom, ...champs(formData), updated_at: new Date().toISOString() })
    .eq("id", id)
    .in("equipe_id", lecture)
    .select("id");
  if (error) return { error: "L'agent n'a pas pu être modifié." };
  if (!data || data.length !== 1) return { error: "Agent introuvable dans ton répertoire." };
  revalidatePath("/casting/agents");
  return { success: true };
}

export async function deleteAgent(id: string) {
  const { profile, lecture } = await equipeAgents();
  if (!profile || lecture.length === 0 || !(isOwner(profile) || profile.role === "chef")) {
    return { error: "Suppression réservée aux cheffes." };
  }
  const { data, error } = await createAdminClient().from("agents").delete().eq("id", id).in("equipe_id", lecture).select("id");
  if (error) return { error: "L'agent n'a pas pu être supprimé." };
  if (!data || data.length !== 1) return { error: "Agent introuvable dans ton répertoire." };
  revalidatePath("/casting/agents");
  return { success: true as const };
}
