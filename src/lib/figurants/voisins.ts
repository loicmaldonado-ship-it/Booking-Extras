import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";
import type { CurrentProfile } from "@/lib/auth/session";
import { aAccesComplet } from "@/lib/auth/owner";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { buildFigurantsQuery } from "./query";
import { FIGURANTS_PAR_PAGE, RESULTATS_MAX, lireContexteListe, type ParamsListe } from "./contexte-liste";
import { listeALEquipe } from "./listes";

export type VoisinsFiche = {
  precedent: string | null;
  suivant: string | null;
  // Rang de la fiche dans la liste (à partir de 1) et taille de la liste.
  position: number;
  total: number;
  // Page de la liste où se trouve cette fiche (pour le lien de retour).
  page: number;
};

// Fiches voisines dans la liste Base Profils telle qu'elle était filtrée : même requête, mêmes droits (les comptes
// sans accès complet n'ont que les résultats de leur recherche), mais seuls les identifiants sont lus.
export async function voisinsDeFiche(
  supabase: ReturnType<typeof createAdminClient>,
  profile: CurrentProfile | null,
  params: ParamsListe,
  id: string
): Promise<VoisinsFiche | null> {
  const ctx = lireContexteListe(params);
  const libreService = aAccesComplet(profile);
  if (!libreService && !ctx.peutChercherSansAccesComplet) return null;
  // Liste de profils dans l'adresse : seulement une liste de l'équipe (jamais celle d'une autre, même recopiée).
  if (ctx.filters.dans_liste && !(await listeALEquipe(profile, ctx.filters.dans_liste))) return null;
  const requete = () => buildFigurantsQuery(supabase, ctx.filters, { profile, colonnes: "id" });
  const ids = libreService
    ? (await fetchAll<{ id: string }>((from, to) => requete().range(from, to).returns<{ id: string }[]>())).data
    : ((await requete().range(0, RESULTATS_MAX - 1).returns<{ id: string }[]>()).data ?? []);
  const i = ids.findIndex((ligne) => ligne.id === id);
  if (i < 0) return null;
  return {
    precedent: ids[i - 1]?.id ?? null,
    suivant: ids[i + 1]?.id ?? null,
    position: i + 1,
    total: ids.length,
    page: libreService ? Math.floor(i / FIGURANTS_PAR_PAGE) + 1 : 1,
  };
}
