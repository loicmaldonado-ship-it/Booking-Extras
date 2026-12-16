"use server";

// Sélection dans la vue globale du Casting (16/12/2026, demande de Loïc : « une petite case avant la photo, pour
// changer rapidement les statuts, avec les mêmes options que quand on est en principale »). La barre d'actions est
// celle de la page Casting (ActionsSelectionRole) ; ce qu'il lui faut pour UN rôle (contacts, modèles de messages,
// journées de présentiel…) n'est lu qu'à la première case cochée, pour garder la vue globale légère.
import { createAdminClient } from "@/lib/supabase/admin";
import { checkProjetAccess, getCurrentProfile } from "@/lib/auth/session";
import { isOwner } from "@/lib/auth/owner";
import { comedienPoolIdFor } from "@/lib/figurants/comedien-privacy";
import { getCastingEntries, getCastingRoles } from "./data";
import { getSiteOrigin } from "@/lib/partage/data";
import { getModelesEquipe } from "@/lib/templates/equipe";
import { getProjetSignatureOrOwnerName } from "@/lib/projets/signature";
import {
  getPresentielAssignmentsByRole,
  getPresentielJourneesWithCreneaux,
  type PresentielAssignment,
  type PresentielJourneeAvecCreneaux,
} from "@/lib/casting-presentiel/journees";
import type { CastingEntry, CastingRole } from "./types";
import type { MessageTemplate } from "@/lib/templates/types";

export type DonneesActionsRole = {
  projetId: string;
  projetNom: string;
  origin: string;
  signature: string;
  role: CastingRole;
  entries: CastingEntry[];
  templates: MessageTemplate[];
  presentielJournees: PresentielJourneeAvecCreneaux[];
  // Une Map ne passe pas entre le serveur et la page : liste de paires [figurant_id, place].
  presentielAssignments: [string, PresentielAssignment][];
};

export async function chargerActionsRole(roleId: string): Promise<{ error?: string; donnees?: DonneesActionsRole }> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(roleId)) return { error: "Rôle introuvable." };
  const supabase = createAdminClient();
  const { data: r } = await supabase.from("casting_roles").select("projet_id").eq("id", roleId).maybeSingle();
  if (!r) return { error: "Rôle introuvable." };
  const projetId = r.projet_id as string;
  const refus = await checkProjetAccess(projetId);
  if (refus) return { error: refus };

  const [{ data: projet }, roles, toutes, origin, templates, signature, presentielJournees, assignments, profile] = await Promise.all([
    supabase.from("projets").select("nom").eq("id", projetId).single(),
    getCastingRoles(projetId),
    getCastingEntries(projetId),
    getSiteOrigin(),
    getModelesEquipe(),
    getProjetSignatureOrOwnerName(supabase, projetId),
    getPresentielJourneesWithCreneaux(projetId),
    getPresentielAssignmentsByRole(projetId),
    getCurrentProfile(),
  ]);
  const role = roles.find((x) => x.id === roleId);
  if (!role || !projet) return { error: "Rôle introuvable." };
  const entries = toutes.filter((e) => e.role_id === roleId);

  // Comédien·nes de la base privée d'une autre équipe : visibles, mais on ne leur écrit pas (comme la page Casting).
  const idsComediens = isOwner(profile) ? [] : [...new Set(entries.filter((e) => e.figurants?.est_comedien).map((e) => e.figurant_id))];
  if (idsComediens.length > 0) {
    const { data: fiches } = await supabase.from("figurants").select("id, comedien_pool_id").in("id", idsComediens);
    const pool = comedienPoolIdFor(profile);
    const autres = new Set((fiches ?? []).filter((f) => f.comedien_pool_id !== pool).map((f) => f.id as string));
    for (const e of entries) if (autres.has(e.figurant_id)) e.hors_equipe = true;
  }

  return {
    donnees: {
      projetId,
      projetNom: projet.nom as string,
      origin,
      signature,
      role,
      entries,
      templates: templates ?? [],
      presentielJournees,
      presentielAssignments: [...(assignments.get(roleId) ?? new Map<string, PresentielAssignment>()).entries()],
    },
  };
}
