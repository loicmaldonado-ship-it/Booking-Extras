import { hasActiveMensurationFilters } from "./mensuration-filters";
import { maySearchProfiles } from "./search-required";
import type { FigurantFilters } from "./query";

// Contexte de la liste Base Profils (filtres de l'adresse) : partagé entre la liste et la fiche, qui s'en sert pour
// proposer « Précédent / Suivant » dans la même liste filtrée et pour revenir à la bonne page.

export const FIGURANTS_PAR_PAGE = 60;
// Un profil se trouve par nom ou par un ou plusieurs critères (comptes sans accès complet).
export const RESULTATS_MAX = 60;

// `liste=1` : la fiche a été ouverte depuis la liste (les liens Précédent / Suivant gardent ce contexte).
// `cree=1` : fiche tout juste créée à la main (proposition d'inviter la personne), jamais un filtre.
export type ParamsListe = FigurantFilters & { vue?: string; page?: string; lancee?: string; liste?: string; cree?: string };

export function lireContexteListe(params: ParamsListe) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- `cree` retiré des filtres
  const { vue, page, lancee, liste, cree, ...bruts } = params;
  const filters = Object.fromEntries(
    Object.entries(bruts).map(([cle, valeur]) => [cle, typeof valeur === "string" ? valeur.trim() : valeur])
  ) as FigurantFilters;
  const recherche = (filters.q ?? "").trim();
  const parCriteres =
    !!(
      filters.ville ||
      filters.genre ||
      ["oui", "non"].includes(filters.myrole ?? "") ||
      ["oui", "non", "voiture", "velo", "moto", "scooter"].includes(filters.vehicule ?? "") ||
      filters.age_min ||
      filters.age_max ||
      filters.langue ||
      filters.sport ||
      filters.aptitude ||
      // Une liste de l'équipe ouverte compte comme une recherche (comptes sans accès complet compris).
      filters.dans_liste
    ) || hasActiveMensurationFilters(filters);
  const typeRecherche = lancee === "1" && ["figurants", "comediens"].includes(filters.profil ?? "");
  return {
    filters,
    recherche,
    parCriteres,
    typeRecherche,
    peutChercherSansAccesComplet: maySearchProfiles(recherche, parCriteres, typeRecherche),
    vue,
    page,
    liste,
  };
}

// Filtres actifs sous forme de paramètres d'adresse (sans la vue ni la page).
export function queryListe(filters: FigurantFilters, typeRecherche: boolean): string {
  return new URLSearchParams([
    ...(Object.entries(filters).filter(([, v]) => v) as [string, string][]),
    ...(typeRecherche ? [["lancee", "1"] as [string, string]] : []),
  ]).toString();
}
