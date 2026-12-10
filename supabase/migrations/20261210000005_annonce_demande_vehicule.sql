-- Véhicule demandé par l'annonce (10/12/2026, demande de Loïc : « que les véhicules n'apparaissent que si c'est
-- demandé dans l'annonce » — des photos de voiture arrivaient dans les candidatures de rôles).
-- false : le formulaire ne pose plus la question du véhicule et ne demande plus sa photo.
alter table public.annonces add column if not exists demande_vehicule boolean not null default false;

-- Annonces déjà créées : la figuration et les silhouettes continuent de demander le véhicule (covoiturage), comme
-- avant ; les annonces de rôles ne le demandent plus. Chaque annonce se règle ensuite à la main.
update public.annonces
   set demande_vehicule = true
 where types_cachet && array['Figurant', 'Silhouette', 'Silhouette parlante']::text[]
    or cardinality(types_cachet) = 0;
