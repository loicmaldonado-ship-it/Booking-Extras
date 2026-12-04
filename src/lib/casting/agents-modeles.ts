import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

// Messages déjà envoyés aux agents, gardés comme modèles de l'équipe (table casting_agents_modeles, lue et écrite
// par le serveur seulement). Le plus récent d'un projet est le point de départ du prochain envoi.

export type ModeleAgent = {
  id: string;
  nom: string;
  sujet: string;
  corps: string;
  projet_id: string | null;
  updated_at: string;
};

const CHAMPS = "id, nom, sujet, corps, projet_id, updated_at";

/** Nom donné automatiquement : « Heureux Gagnants — 04/12/2026 14:32 ». */
export function nomModeleAgent(nomProjet: string, maintenant: Date = new Date()): string {
  const d = maintenant.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Paris" });
  const h = maintenant.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });
  return `${nomProjet} — ${d} ${h}`;
}

/** Dernier message envoyé pour ce projet, ou null s'il n'y en a jamais eu. */
export async function dernierMessageAgents(projetId: string): Promise<ModeleAgent | null> {
  const { data } = await createAdminClient()
    .from("casting_agents_modeles")
    .select(CHAMPS)
    .eq("projet_id", projetId)
    .order("updated_at", { ascending: false })
    .limit(1)
    .returns<ModeleAgent[]>();
  return data?.[0] ?? null;
}

/** Messages précédemment envoyés par l'équipe (tous projets), du plus récent au plus ancien. */
export async function modelesAgentsEquipe(equipeIds: string[], limite = 40): Promise<ModeleAgent[]> {
  if (equipeIds.length === 0) return [];
  const { data } = await createAdminClient()
    .from("casting_agents_modeles")
    .select(CHAMPS)
    .in("equipe_id", equipeIds)
    .order("updated_at", { ascending: false })
    .limit(limite)
    .returns<ModeleAgent[]>();
  return data ?? [];
}

/**
 * Garde un message envoyé comme modèle. Un message identique (même projet, même texte) n'est pas dupliqué :
 * il remonte simplement en tête. Ne lève jamais d'erreur : l'envoi est déjà parti, un échec ici ne doit pas le cacher.
 */
export async function enregistrerModeleAgent(opts: {
  equipeId: string;
  projetId: string;
  nomProjet: string;
  sujet: string;
  corps: string;
}): Promise<void> {
  try {
    const admin = createAdminClient();
    const maintenant = new Date().toISOString();
    const { data: existant } = await admin
      .from("casting_agents_modeles")
      .select("id")
      .eq("equipe_id", opts.equipeId)
      .eq("projet_id", opts.projetId)
      .eq("sujet", opts.sujet)
      .eq("corps", opts.corps)
      .limit(1)
      .maybeSingle<{ id: string }>();
    if (existant) {
      await admin.from("casting_agents_modeles").update({ updated_at: maintenant }).eq("id", existant.id);
      return;
    }
    await admin.from("casting_agents_modeles").insert({
      equipe_id: opts.equipeId,
      projet_id: opts.projetId,
      nom: nomModeleAgent(opts.nomProjet),
      sujet: opts.sujet,
      corps: opts.corps,
    });
  } catch {
    // modèle non enregistré : sans conséquence pour les mails déjà partis
  }
}
