"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentProfile } from "@/lib/auth/session";
import { comedienPoolClause } from "@/lib/figurants/comedien-privacy";
import { geocoderLieuSur } from "./geocode";
import type { Point } from "./distance";
import { COLONNES_GEO, localiserProfils, type ProfilGeo } from "./figurant-geo";

const LOT_MAX = 60;

// Calcule la position des profils indiqués (les 60 premiers par appel : une liste d'ids plus longue ferait une requête trop
// longue pour la base) : la page de la carte rappelle jusqu'à ce qu'il n'en
// reste plus. Réservé à l'équipe connectée ; les fiches comédien·nes d'une autre équipe restent invisibles.
export async function localiserLot(
  ids: string[]
): Promise<{
  error?: string;
  restants: number;
  // Profils traités à cet appel (positions trouvées ou « introuvable » enregistré).
  points: { id: string; lat: number | null; lng: number | null }[];
  // Profils essayés à cet appel, résolus ou non (un service en panne ne résout rien) : à ne pas redemander tout de suite.
  essayes: string[];
}> {
  const profil = await getCurrentProfile();
  if (!profil) return { error: "Non autorisé.", restants: 0, points: [], essayes: [] };
  const demandes = ids.filter((id) => typeof id === "string" && id.length > 0).slice(0, LOT_MAX);
  if (demandes.length === 0) return { restants: 0, points: [], essayes: [] };
  const supabase = createAdminClient();
  let requete = supabase.from("figurants").select(COLONNES_GEO).in("id", demandes);
  const clause = comedienPoolClause(profil);
  if (clause) requete = requete.or(clause);
  const { data, error } = await requete.returns<ProfilGeo[]>();
  if (error) return { error: error.message, restants: 0, points: [], essayes: [] };
  const profils = data ?? [];
  const { profils: apres, restants } = await localiserProfils(supabase, profils, LOT_MAX);
  // Seuls les profils dont la position a été enregistrée comptent comme traités.
  const traites = apres.filter((p, i) => p.geo_cle !== profils[i].geo_cle);
  return {
    restants,
    points: traites.map((p) => ({ id: p.id, lat: p.lat, lng: p.lng })),
    essayes: demandes,
  };
}

// Position d'un lieu saisi à la main (lieu de la journée de tournage) pour l'afficher sur la carte.
export async function localiserLieu(texte: string): Promise<Point | null> {
  if (!(await getCurrentProfile())) return null;
  if (typeof texte !== "string" || texte.length > 300) return null;
  return geocoderLieuSur(texte);
}
