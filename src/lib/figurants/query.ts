import type { createAdminClient } from "@/lib/supabase/admin";
import { MENSURATION_RANGE_FIELDS, MENSURATION_TEXT_FIELDS, type MensurationFilters } from "@/lib/figurants/mensuration-filters";
import { comedienPoolClause, comedienPoolIdFor } from "@/lib/figurants/comedien-privacy";
import { buildProfileSearchFilter } from "./search-filter";
import type { CurrentProfile } from "@/lib/auth/session";

export type FigurantFilters = {
  q?: string;
  ville?: string;
  myrole?: string;
  vehicule?: string;
  genre?: string;
  age_min?: string;
  age_max?: string;
  profil?: string;
  // Langue parlée, sport pratiqué, aptitude particulière (valeur exacte, voir src/lib/figurants/aptitudes.ts).
  langue?: string;
  sport?: string;
  aptitude?: string;
  // Liste de profils de l'équipe (identifiant) : seuls les profils rangés dedans. La page vérifie que la liste est
  // bien à l'équipe avant de garder ce filtre.
  dans_liste?: string;
} & MensurationFilters;

// Pas de colonne "âge" — calculé depuis date_naissance directement dans la
// requête (plutôt qu'en mémoire après coup) pour rester filtrable côté
// base même sur une liste de plusieurs milliers de profils.
function dateIlYA(annees: number): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() - annees);
  return d.toISOString().slice(0, 10);
}

export function buildFigurantsQuery(
  supabase: ReturnType<typeof createAdminClient>,
  params: FigurantFilters,
  // colonnes : « * » par défaut ; « id » pour ne lire que les identifiants (fiches voisines).
  options?: { withCount?: boolean; profile?: CurrentProfile | null; colonnes?: string }
) {
  const dansListe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(params.dans_liste ?? "") ? params.dans_liste! : null;
  let query = supabase
    .from("figurants")
    // Liste de profils : jointure sur les rangements de la liste (jamais une suite d'identifiants dans l'adresse).
    .select(`${options?.colonnes ?? "*"}${dansListe ? ", liste_profils_membres!inner(liste_id)" : ""}`, options?.withCount ? { count: "exact" } : undefined)
    .eq("confirme", true)
    .order("nom", { ascending: true })
    .order("prenom", { ascending: true })
    // Clé unique en dernier : l'ordre reste le même d'une page à l'autre (homonymes).
    .order("id", { ascending: true });

  if (dansListe) query = query.eq("liste_profils_membres.liste_id", dansListe);

  // Base partagée des figurant·es : seulement les profils avec un accès compte. La base casting
  // (comédien·nes, personnes venues par un lien sans compte) n'a pas de compte : elle reste visible,
  // limitée à la base privée de chaque chef·fe (comedienPoolClause ci-dessous).
  if (params.profil !== "comediens") query = query.eq("acces_compte", true);

  // Séparation figurant·es de figuration / comédien·nes (profils "rôle") —
  // deux pools distincts, jamais mélangés dans une même liste : les
  // comédien·nes ont souvent des fiches minimales (juste le nom) qui
  // noieraient les filtres pensés pour la figuration (mensurations,
  // véhicule...), et inversement.
  // Onglet Comédien·nes : les fiches comédien·nes (base privée de chaque chef·fe, voir comedien-privacy.ts) + les
  // figurant·es avec compte que l'équipe a castées comme comédien·nes (equipes_comedien, 07/12/2026).
  // Onglet Figurant·es : toute la base commune, y compris les profils qu'une autre équipe a castés dans un rôle.
  const pool = comedienPoolClause(options?.profile ?? null) ? comedienPoolIdFor(options?.profile ?? null) : null;
  if (params.profil === "comediens") {
    query = query.or(
      pool
        ? `and(est_comedien.eq.true,comedien_pool_id.eq.${pool}),and(est_comedien.eq.false,acces_compte.eq.true,equipes_comedien.cs.{${pool}})`
        : "est_comedien.eq.true,and(est_comedien.eq.false,acces_compte.eq.true,equipes_comedien.not.is.null)"
    );
  } else {
    query = query.eq("est_comedien", false);
  }

  const searchFilter = buildProfileSearchFilter(params.q);
  if (searchFilter) query = query.or(searchFilter);
  if (params.ville) {
    query = query.ilike("ville", `%${params.ville}%`);
  }
  if (params.myrole === "oui") {
    query = query.eq("compte_myrole", true);
  } else if (params.myrole === "non") {
    query = query.eq("compte_myrole", false);
  }
  if (params.genre) {
    query = query.eq("genre", params.genre);
  }
  if (params.age_min) {
    // Née il y a au moins age_min ans (ou avant) → au moins cet âge.
    query = query.lte("date_naissance", dateIlYA(Number(params.age_min)));
  }
  if (params.age_max) {
    // N'a pas encore atteint age_max + 1 ans → au plus cet âge.
    query = query.gt("date_naissance", dateIlYA(Number(params.age_max) + 1));
  }
  if (params.code_postal) {
    query = query.ilike("code_postal", `${params.code_postal}%`);
  }
  for (const f of MENSURATION_RANGE_FIELDS) {
    const min = params[`${f.key}_min`];
    const max = params[`${f.key}_max`];
    if (min) query = query.gte(f.column, Number(min));
    if (max) query = query.lte(f.column, Number(max));
  }
  for (const f of MENSURATION_TEXT_FIELDS) {
    const value = params[f.key];
    if (value) query = query.ilike(f.key, `%${value}%`);
  }
  if (params.langue) query = query.contains("langues", [params.langue]);
  if (params.sport) query = query.contains("sports", [params.sport]);
  if (params.aptitude) query = query.contains("aptitudes", [params.aptitude]);
  if (params.vehicule === "oui") {
    query = query.eq("a_vehicule", true);
  } else if (params.vehicule === "non") {
    query = query.eq("a_vehicule", false);
  } else if (params.vehicule === "voiture") {
    query = query.eq("vehicule_voiture", true);
  } else if (params.vehicule === "velo") {
    query = query.eq("vehicule_velo", true);
  } else if (params.vehicule === "moto") {
    query = query.eq("vehicule_moto", true);
  } else if (params.vehicule === "scooter") {
    query = query.eq("vehicule_scooter", true);
  }

  return query;
}
