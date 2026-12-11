"use server";

import { getCurrentProfile } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { comedienPoolClause } from "@/lib/figurants/comedien-privacy";
import { completerChoix } from "@/lib/figurants/choix";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { getPortraitsByFigurantId } from "@/lib/documents/data";

// ville et date_naissance : pour distinguer deux homonymes dans la fenêtre de recherche (absentes pour un compte sans
// la section Base Profils, qui ne reçoit que les noms).
export type ChoixProfil = {
  id: string;
  prenom: string;
  nom: string;
  est_comedien?: boolean;
  ville?: string | null;
  date_naissance?: string | null;
};

// Profils proposés par les boutons « + Ajouter un profil » (Casting, journée de Bookings, journée d'essayages). Chargés
// seulement quand on ouvre la recherche (09/12/2026) : ces pages chargeaient toute la Base Profils (2 116 profils) à
// chaque ouverture, pour un bouton utilisé de temps en temps. Même liste qu'avant : soumise à la RLS (profils sans compte et comédien·nes privé·es des
// autres équipes exclus), complétée pour un·e assistant·e sans accès à la Base Profils (voir choix.ts).
export async function chargerChoixProfils(): Promise<{ profils?: ChoixProfil[]; error?: string }> {
  const profile = await getCurrentProfile();
  if (!profile) return { error: "Session expirée : reconnecte-toi." };

  // Une requête neuve par paquet : avec une requête partagée, .range() faisait lire la même plage à tous les paquets
  // lancés ensemble, et les profils entre le 1 000e et le 2 000e manquaient (11/12/2026).
  const client = await createServerSupabaseClient();
  const comedienClause = comedienPoolClause(profile);
  const requete = () => {
    const q = client.from("figurants").select("id, prenom, nom, est_comedien, ville, date_naissance").order("nom").order("prenom").order("id");
    return comedienClause ? q.or(comedienClause) : q;
  };

  const { data, error } = await fetchAll<ChoixProfil>((a, b) => requete().range(a, b));
  if (error) return { error: "Impossible de charger la liste des profils. Réessaie." };
  const profils = await completerChoix(data, profile, (c) => ({ id: c.id, prenom: c.prenom, nom: c.nom, est_comedien: false }));
  return { profils };
}

// Visages des profils affichés dans la fenêtre de recherche, demandés à mesure qu'ils apparaissent (60 au plus par
// appel). Seules les fiches que ce compte peut lire (RLS) reçoivent une photo : un compte sans la section Base Profils
// garde les noms seuls.
export async function portraitsDeProfils(ids: string[]): Promise<{ portraits?: Record<string, string | null>; error?: string }> {
  const profile = await getCurrentProfile();
  if (!profile) return { error: "Session expirée : reconnecte-toi." };
  if (!Array.isArray(ids) || ids.length > 60 || ids.some((id) => typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id))) {
    return { error: "Sélection de profils invalide." };
  }
  if (ids.length === 0) return { portraits: {} };
  const { data: lisibles, error } = await (await createServerSupabaseClient()).from("figurants").select("id").in("id", ids);
  if (error) return { error: "Impossible de charger les photos." };
  const autorises = (lisibles ?? []).map((l) => l.id as string);
  const urls = await getPortraitsByFigurantId(autorises);
  return { portraits: Object.fromEntries(ids.map((id) => [id, urls.get(id) ?? null])) };
}
