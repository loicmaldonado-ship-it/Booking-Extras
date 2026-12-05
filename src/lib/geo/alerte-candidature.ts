import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";
import { alerteDistance, pointValide, type AlerteDistance } from "./distance";
import { COLONNES_GEO, localiserProfils, pointDuProfil, type ProfilGeo } from "./figurant-geo";

// Alerte « loin du décor » d'une seule candidature (tri rapide) ; null si l'annonce ne cible pas de lieu.
export async function alerteDistancePourFigurant(
  supabase: ReturnType<typeof createAdminClient>,
  annonceId: string,
  figurantId: string
): Promise<AlerteDistance | null> {
  try {
    const { data: a } = await supabase
      .from("annonces")
      .select("ciblage_lieu, lieu_decor_lat, lieu_decor_lng, lieu_decor_rayon_km")
      .eq("id", annonceId)
      .maybeSingle<{ ciblage_lieu: boolean; lieu_decor_lat: number | null; lieu_decor_lng: number | null; lieu_decor_rayon_km: number }>();
    const decor = pointValide(a?.lieu_decor_lat, a?.lieu_decor_lng);
    if (!a?.ciblage_lieu || !decor) return null;
    const { data: g } = await supabase.from("figurants").select(COLONNES_GEO).eq("id", figurantId).maybeSingle<ProfilGeo>();
    if (!g) return null;
    const { profils } = await localiserProfils(supabase, [g]);
    return alerteDistance(decor, a.lieu_decor_rayon_km, pointDuProfil(profils[0]));
  } catch {
    return null;
  }
}
