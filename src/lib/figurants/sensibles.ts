import "server-only";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { createAdminClient } from "@/lib/supabase/admin";

// Profils sensibles (10/12/2026) : leur contact n'est pas sur la fiche mais dans une table à part
// (figurant_contacts_reserves), lisible des seuls comptes désignés (Loïc, Mathieu, Marie, Jodie). Tout passe ici par
// la session de la personne connectée : c'est la base qui décide, pas l'écran.

export type ContactReserve = { email: string | null; telephone: string | null; adresse: string | null; email_myrole: string | null };

const COLONNES = "figurant_id, email, telephone, adresse, email_myrole";

/** La personne connectée fait-elle partie des comptes qui voient les contacts réservés ? */
export async function voitProfilsSensibles(): Promise<boolean> {
  const { data } = await (await createServerSupabaseClient()).rpc("voit_profils_sensibles");
  return data === true;
}

/** Contacts réservés de ces fiches, pour la personne connectée : vide si elle n'y a pas droit. */
export async function contactsReserves(figurantIds: string[]): Promise<Map<string, ContactReserve>> {
  const ids = Array.from(new Set(figurantIds.filter(Boolean)));
  const resultat = new Map<string, ContactReserve>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await (await createServerSupabaseClient())
      .from("figurant_contacts_reserves")
      .select(COLONNES)
      .in("figurant_id", ids.slice(i, i + 200))
      .returns<(ContactReserve & { figurant_id: string })[]>();
    for (const { figurant_id, ...contact } of data ?? []) resultat.set(figurant_id, contact);
  }
  return resultat;
}

/** Fiche telle que la voit un compte désigné : son contact réservé remis à sa place habituelle. */
export function avecContactReserve<T extends object>(figurant: T, contact: ContactReserve | undefined): T {
  return contact ? { ...figurant, ...contact } : figurant;
}

/**
 * Fiche d'un profil sensible prête pour le formulaire : avec son contact pour un compte désigné, sinon marquée
 * « contact masqué » (les champs de contact du formulaire sont alors fermés). Sans effet sur les autres fiches.
 */
export async function ficheAvecContactPourFormulaire<T extends { id: string; sensible?: boolean }>(
  figurant: T
): Promise<T & { contact_reserve_masque?: boolean }> {
  if (!figurant.sensible) return figurant;
  if (!(await voitProfilsSensibles())) return { ...figurant, contact_reserve_masque: true };
  return avecContactReserve(figurant, (await contactsReserves([figurant.id])).get(figurant.id));
}

/**
 * Lien de casting ou ajout rapide : cet email est-il celui d'un profil sensible de cette équipe ? Sa fiche est alors
 * reprise au lieu d'en créer une seconde qui porterait son contact à la vue de tous. Lecture par le client de
 * service (ces parcours n'ont pas toujours de session) : ne renvoie que l'identifiant et le prénom.
 */
export async function ficheSensibleParEmail(
  supabase: ReturnType<typeof createAdminClient>,
  email: string,
  equipeId: string | null
): Promise<{ id: string; prenom: string } | null> {
  if (!email || !equipeId) return null;
  const { data: coffres } = await supabase
    .from("figurant_contacts_reserves")
    .select("figurant_id")
    .ilike("email", email.replace(/[\\%_]/g, "\\$&"))
    .limit(20);
  const ids = (coffres ?? []).map((c) => c.figurant_id as string);
  if (ids.length === 0) return null;
  const { data } = await supabase
    .from("figurants")
    .select("id, prenom")
    .in("id", ids)
    .eq("sensible", true)
    .eq("est_comedien", true)
    .eq("comedien_pool_id", equipeId)
    .limit(1)
    .maybeSingle<{ id: string; prenom: string }>();
  return data ?? null;
}
