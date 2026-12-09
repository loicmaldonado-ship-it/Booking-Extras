"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { equipeAgents } from "./equipe";

// Assistant·e d'un agent, lu·e et modifié·e par toute l'équipe depuis la fiche ou la carte Casting, dans le répertoire
// de l'équipe (jamais celui d'une autre). L'agent est retrouvé par son email : c'est lui qui déclenche la copie.
export type AssistantAgent = { nom: string | null; email: string | null; telephone: string | null };

const literalLike = (v: string) => v.replace(/[\\%_]/g, "\\$&");
const EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;

export async function lireAssistantAgent(agentEmail: string): Promise<{ error?: string; assistant?: AssistantAgent }> {
  const { lecture } = await equipeAgents();
  if (lecture.length === 0) return { error: "Non autorisé." };
  const email = agentEmail?.trim().toLowerCase();
  if (!email) return { error: "Ajoute d'abord l'email de l'agent." };
  const { data, error } = await createAdminClient()
    .from("agents")
    .select("assistant_nom, assistant_email, assistant_telephone")
    .in("equipe_id", lecture)
    .ilike("email", literalLike(email))
    .limit(1)
    .maybeSingle();
  if (error) return { error: "Impossible de lire l'assistant·e." };
  return { assistant: { nom: data?.assistant_nom ?? null, email: data?.assistant_email ?? null, telephone: data?.assistant_telephone ?? null } };
}

export async function enregistrerAssistantAgent(
  agent: { email: string; nom?: string | null; agence?: string | null; telephone?: string | null },
  assistant: AssistantAgent
): Promise<{ error?: string }> {
  const { lecture, ecriture } = await equipeAgents();
  if (!ecriture) return { error: "Non autorisé." };
  const agentEmail = agent.email?.trim().toLowerCase();
  if (!agentEmail) return { error: "Ajoute d'abord l'email de l'agent." };
  const propre = (v: string | null | undefined) => v?.trim() || null;
  const valeurs = {
    assistant_nom: propre(assistant.nom),
    assistant_email: propre(assistant.email)?.toLowerCase() ?? null,
    assistant_telephone: propre(assistant.telephone),
  };
  if (valeurs.assistant_email && !EMAIL.test(valeurs.assistant_email)) return { error: "Email de l'assistant·e invalide." };
  if (valeurs.assistant_email === agentEmail) return { error: "C'est l'email de l'agent : mets celui de l'assistant·e." };

  const supabase = createAdminClient();
  const { data: existants, error } = await supabase.from("agents").select("id").in("equipe_id", lecture).ilike("email", literalLike(agentEmail));
  if (error) return { error: "Impossible de retrouver l'agent." };
  const maintenant = new Date().toISOString();
  if (existants && existants.length > 0) {
    const { error: majError } = await supabase
      .from("agents")
      .update({ ...valeurs, updated_at: maintenant })
      .in("id", existants.map((a) => a.id))
      .in("equipe_id", lecture);
    if (majError) return { error: "L'assistant·e n'a pas pu être enregistré·e." };
  } else {
    // Agent saisi sur la fiche mais pas encore dans le répertoire de l'équipe : on l'y range avec son assistant·e.
    const { error: creationError } = await supabase.from("agents").insert({
      nom: propre(agent.nom) ?? agentEmail,
      agence: propre(agent.agence),
      email: agentEmail,
      telephone: propre(agent.telephone),
      equipe_id: ecriture,
      ...valeurs,
    });
    if (creationError) return { error: "L'assistant·e n'a pas pu être enregistré·e." };
  }
  revalidatePath("/casting/agents");
  return {};
}
