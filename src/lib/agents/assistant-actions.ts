"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentProfile } from "@/lib/auth/session";
import { aAccesComplet } from "@/lib/auth/owner";

// Assistant·e d'un agent, lu·e et modifié·e par toute l'équipe depuis la fiche ou la carte Casting (et dans le répertoire
// Casting → 🤝 Agents). L'agent est retrouvé par son email : c'est lui qui déclenche la copie des mails Casting.
export type AssistantAgent = { nom: string | null; email: string | null; telephone: string | null };

const literalLike = (v: string) => v.replace(/[\\%_]/g, "\\$&");
const EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;

export async function lireAssistantAgent(agentEmail: string): Promise<{ error?: string; assistant?: AssistantAgent }> {
  if (!(await getCurrentProfile())) return { error: "Non autorisé." };
  const email = agentEmail?.trim().toLowerCase();
  if (!email) return { error: "Ajoute d'abord l'email de l'agent." };
  const { data, error } = await createAdminClient()
    .from("agents")
    .select("assistant_nom, assistant_email, assistant_telephone")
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
  // Répertoire commun à toutes les équipes : modification réservée à l'accès complet (voir agents/actions.ts).
  if (!aAccesComplet(await getCurrentProfile())) return { error: "Modification réservée aux comptes à accès complet." };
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
  const { data: existants, error } = await supabase.from("agents").select("id").ilike("email", literalLike(agentEmail));
  if (error) return { error: "Impossible de retrouver l'agent." };
  const maintenant = new Date().toISOString();
  if (existants && existants.length > 0) {
    const { error: majError } = await supabase.from("agents").update({ ...valeurs, updated_at: maintenant }).in("id", existants.map((a) => a.id));
    if (majError) return { error: "L'assistant·e n'a pas pu être enregistré·e." };
  } else {
    // Agent saisi sur la fiche mais pas encore dans le répertoire : on l'y range avec son assistant·e.
    const { error: creationError } = await supabase.from("agents").insert({
      nom: propre(agent.nom) ?? agentEmail,
      agence: propre(agent.agence),
      email: agentEmail,
      telephone: propre(agent.telephone),
      ...valeurs,
    });
    if (creationError) return { error: "L'assistant·e n'a pas pu être enregistré·e." };
  }
  revalidatePath("/casting/agents");
  return {};
}
