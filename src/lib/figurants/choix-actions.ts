"use server";

import { getCurrentProfile } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { comedienPoolClause } from "@/lib/figurants/comedien-privacy";
import { completerChoix } from "@/lib/figurants/choix";
import { fetchAll } from "@/lib/supabase/fetch-all";

export type ChoixProfil = { id: string; prenom: string; nom: string; est_comedien?: boolean };

// Profils proposés par les boutons « + Ajouter un profil » (Casting, journée de Bookings, journée d'essayages). Chargés
// seulement quand on ouvre la recherche (09/12/2026) : ces pages chargeaient toute la Base Profils (2 116 profils) à
// chaque ouverture, pour un bouton utilisé de temps en temps. Même liste qu'avant : soumise à la RLS (profils sans compte et comédien·nes privé·es des
// autres équipes exclus), complétée pour un·e assistant·e sans accès à la Base Profils (voir choix.ts).
export async function chargerChoixProfils(): Promise<{ profils?: ChoixProfil[]; error?: string }> {
  const profile = await getCurrentProfile();
  if (!profile) return { error: "Session expirée : reconnecte-toi." };

  let requete = (await createServerSupabaseClient())
    .from("figurants")
    .select("id, prenom, nom, est_comedien")
    .order("nom")
    .order("prenom")
    .order("id");
  const comedienClause = comedienPoolClause(profile);
  if (comedienClause) requete = requete.or(comedienClause);

  const { data, error } = await fetchAll<ChoixProfil>((a, b) => requete.range(a, b));
  if (error) return { error: "Impossible de charger la liste des profils. Réessaie." };
  const profils = await completerChoix(data, profile, (c) => ({ id: c.id, prenom: c.prenom, nom: c.nom, est_comedien: false }));
  return { profils };
}
