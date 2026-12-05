import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";
import { adresseRenseignee, cleAdresse, geoAJour, geocoderAdresse } from "./geocode";
import { pointValide, type Point } from "./distance";

type Admin = ReturnType<typeof createAdminClient>;

export type ProfilGeo = {
  id: string;
  adresse: string | null;
  code_postal: string | null;
  ville: string | null;
  lat: number | null;
  lng: number | null;
  geo_cle: string | null;
};

// Colonnes à lire pour pouvoir localiser un profil.
export const COLONNES_GEO = "id, adresse, code_postal, ville, lat, lng, geo_cle";

// Position d'un profil déjà calculée pour son adresse actuelle (sinon null : à recalculer ou introuvable).
export function pointDuProfil(p: Pick<ProfilGeo, "lat" | "lng">): Point | null {
  return pointValide(p.lat, p.lng);
}

export function aLocaliser(p: ProfilGeo): boolean {
  return !geoAJour(p);
}

// Calcule et enregistre la position des profils dont l'adresse a changé (ou jamais calculée), `max` au plus par appel,
// quelques-uns en parallèle. Renvoie les profils à jour et ce qu'il en reste. Ne lève jamais d'erreur : la position
// est facultative, un profil non localisé est simplement ignoré (pas d'alerte, pas de point sur la carte).
export async function localiserProfils(
  supabase: Admin,
  profils: ProfilGeo[],
  max = 60
): Promise<{ profils: ProfilGeo[]; restants: number }> {
  const aFaire = profils.filter(aLocaliser);
  const lot = aFaire.slice(0, max);
  const resultats = new Map<string, ProfilGeo>();
  const parallele = 10;
  for (let i = 0; i < lot.length; i += parallele) {
    await Promise.all(
      lot.slice(i, i + parallele).map(async (p) => {
        try {
          const cle = cleAdresse(p);
          const point = adresseRenseignee(p) ? await geocoderAdresse(p) : null;
          const { error } = await supabase
            .from("figurants")
            .update({ lat: point?.lat ?? null, lng: point?.lng ?? null, geo_cle: cle })
            .eq("id", p.id);
          if (!error) resultats.set(p.id, { ...p, lat: point?.lat ?? null, lng: point?.lng ?? null, geo_cle: cle });
        } catch {
          // Service de localisation en panne : on n'enregistre rien (réessai à la prochaine ouverture), ni « introuvable ».
        }
      })
    );
  }
  return {
    profils: profils.map((p) => resultats.get(p.id) ?? p),
    restants: Math.max(0, aFaire.length - resultats.size),
  };
}
