"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkProjetAccess } from "@/lib/auth/session";
import { createBookingsFromDropBulk } from "@/lib/bookings/actions";
import { isValidBookingDate } from "@/lib/bookings/drop-guard";
import { CACHETS, type Cachet } from "@/lib/candidatures/types";
import { partenaireDeLEntree, partenairesDuProjet } from "@/lib/casting/partenaires";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const JOURS_MAX = 31;

// Jours (inclus) entre deux dates ISO ; null si invalide ou trop long.
function joursEntre(debut: string, fin: string): string[] | null {
  const d = new Date(`${debut}T00:00:00.000Z`);
  const f = new Date(`${fin}T00:00:00.000Z`);
  if (f < d) return null;
  const jours: string[] = [];
  for (let t = d.getTime(); t <= f.getTime(); t += 86_400_000) {
    jours.push(new Date(t).toISOString().slice(0, 10));
    if (jours.length > JOURS_MAX) return null;
  }
  return jours;
}

// Envoie en booking les profils « Validé » d'un rôle de casting : un booking par personne et par jour, avec la
// fonction (par défaut le nom du rôle) et le cachet choisis. Seuls les profils au statut Validé sont acceptés ; les
// personnes déjà bookées ces jours-là sont comptées à part, jamais dupliquées.
export async function envoyerValidesEnBooking(params: {
  roleId: string;
  entryIds: string[];
  dateDebut: string;
  dateFin: string | null;
  fonction: string;
  cachet: Cachet;
}): Promise<{ error?: string; ok?: number; deja?: number }> {
  const { roleId, entryIds, dateDebut, dateFin, fonction, cachet } = params ?? {};
  if (typeof roleId !== "string" || !UUID.test(roleId)) return { error: "Rôle invalide." };
  if (!Array.isArray(entryIds) || entryIds.length === 0 || entryIds.length > 300 || !entryIds.every((id) => typeof id === "string" && UUID.test(id))) {
    return { error: "Sélection invalide." };
  }
  if (!isValidBookingDate(dateDebut) || (dateFin !== null && !isValidBookingDate(dateFin))) return { error: "Choisis une date de tournage valide." };
  const jours = joursEntre(dateDebut, dateFin ?? dateDebut);
  if (!jours) return { error: `Période invalide (${JOURS_MAX} jours au maximum).` };
  if (typeof fonction !== "string" || !fonction.trim() || fonction.length > 120) return { error: "Indique la fonction." };
  if (!CACHETS.includes(cachet)) return { error: "Choisis un cachet." };

  const supabase = createAdminClient();
  const { data: role } = await supabase.from("casting_roles").select("id, projet_id").eq("id", roleId).maybeSingle();
  if (!role) return { error: "Rôle introuvable." };
  const refus = await checkProjetAccess(role.projet_id);
  if (refus) return { error: refus };

  const ids = Array.from(new Set(entryIds));
  const { data: entries, error } = await supabase
    .from("casting_entries")
    .select("id, figurant_id, statut, candidature_id")
    .eq("role_id", roleId)
    .in("id", ids);
  if (error || !entries || entries.length !== ids.length) return { error: "Sélection impossible à vérifier. Actualise la page et réessaie." };
  if (entries.some((e) => e.statut !== "valide")) return { error: "Seuls les profils au statut « Validé » peuvent être envoyés en booking." };

  // Couple : le ou la partenaire part aussi en booking (mêmes jours, fonction et cachet), pour être dans l'export
  // Myrole et avoir sa fiche de paie.
  const couples = await partenairesDuProjet(role.projet_id);
  const partenaires = entries.map((e) => partenaireDeLEntree(couples, e)?.id).filter((id): id is string => !!id);
  const figurantIds = Array.from(new Set([...entries.map((e) => e.figurant_id), ...partenaires]));
  const res = await createBookingsFromDropBulk(figurantIds, role.projet_id, jours, undefined, fonction.trim(), cachet);
  if (res.error) return { error: res.error, ok: res.ok, deja: res.deja };

  revalidatePath("/casting");
  revalidatePath("/bookings");
  return { ok: res.ok, deja: res.deja };
}
