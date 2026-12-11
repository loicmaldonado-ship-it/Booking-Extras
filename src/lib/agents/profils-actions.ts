"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { getPortraitsByFigurantId } from "@/lib/documents/data";
import { partieRoleClause } from "@/lib/figurants/comedien-privacy";
import { equipeAgents } from "./equipe";

export type ProfilDeLAgent = { id: string; prenom: string; nom: string; photo: string | null };

const literalLike = (v: string) => v.replace(/[\\%_]/g, "\\$&");

// Profils rattachés à un agent du répertoire de l'équipe : fiches dont l'agent a cet email (ou, sans email, ce nom).
// Partie « rôle » des fiches : la base privée de l'équipe, et les profils avec compte que cette équipe a castés (ou
// que personne n'a castés) ; jamais ceux qu'une autre équipe gère comme comédien·nes. 200 au plus.
export async function profilsDeLAgent(agentId: string): Promise<{ error?: string; profils?: ProfilDeLAgent[]; tronque?: boolean }> {
  const { profile, lecture } = await equipeAgents();
  if (!profile || lecture.length === 0) return { error: "Non autorisé." };
  const supabase = createAdminClient();
  const { data: agent } = await supabase.from("agents").select("nom, email").eq("id", agentId).in("equipe_id", lecture).maybeSingle();
  if (!agent) return { error: "Agent introuvable dans ton répertoire." };

  let requete = supabase.from("figurants").select("id, prenom, nom").order("nom").order("prenom").limit(201);
  requete = agent.email ? requete.ilike("agent_email", literalLike(agent.email.trim())) : requete.ilike("agent_nom", literalLike(agent.nom.trim()));
  const clause = partieRoleClause(profile);
  if (clause) requete = requete.or(clause);
  const { data, error } = await requete.returns<{ id: string; prenom: string; nom: string }[]>();
  if (error) return { error: "Impossible de charger les profils." };
  const liste = (data ?? []).slice(0, 200);
  const photos = await getPortraitsByFigurantId(liste.map((f) => f.id));
  return { profils: liste.map((f) => ({ ...f, photo: photos.get(f.id) ?? null })), tronque: (data ?? []).length > 200 };
}
