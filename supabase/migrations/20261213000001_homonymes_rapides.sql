-- Homonymes du Casting : la même recherche, sans comparer chaque fiche de rôle à toute la base (13/12/2026).
--
-- Mesuré sur le vrai site : la page Casting mettait 6,6 s à s'ouvrir sur une catégorie de 330 profils, contre 0,5 s
-- sans profils. Reproduit en local avec 6 000 profils : cette fonction prenait 12 à 20 s pour 330 fiches.
--
-- Cause : la table des profils a des règles d'accès (RLS). Postgres n'a alors le droit d'utiliser un index que pour
-- une comparaison « sans fuite » ; nom_normalise() ne l'est pas, donc l'index figurants_nom_normalise_idx est
-- ignoré. Et comme le planificateur croit qu'il n'y a qu'une fiche à comparer, il choisit une boucle : toute la base
-- est relue, et son nom recalculé, pour CHAQUE fiche (1,2 million de comparaisons pour 200 fiches).
--
-- Correctif, sans rien changer aux règles d'accès ni au résultat :
--  - les fiches demandées sont lues une fois, leur nom normalisé calculé une fois (CTE matérialisée) ;
--  - la boucle est interdite dans cette fonction (enable_nestloop = off) : la base est lue UNE fois et rapprochée
--    des fiches par hachage. Même volume : 0,06 s.
-- Toujours lue avec les droits de la personne connectée (security invoker).
create or replace function public.homonymes_base(p_ids uuid[])
returns table (fiche_id uuid, profil_id uuid, prenom text, nom text, date_naissance date, ville text)
language sql stable security invoker set search_path = '' set enable_nestloop = off as $fn$
  with fiches as materialized (
    select m.id, public.nom_normalise(m.nom) as cle_nom, public.nom_normalise(m.prenom) as cle_prenom, m.homonymes_ecartes
    from public.figurants m
    where m.id = any (p_ids)
      and m.est_comedien and not m.acces_compte and m.cree_via_casting and not m.sensible
      and public.nom_normalise(m.nom) <> ''
  )
  select m.id, k.id, k.prenom, k.nom, k.date_naissance, k.ville
  from fiches m
  join public.figurants k
    on public.nom_normalise(k.nom) = m.cle_nom
   and public.nom_normalise(k.prenom) = m.cle_prenom
  where k.acces_compte and not k.est_comedien
    and not (k.id = any (m.homonymes_ecartes))
  order by m.id, k.nom, k.prenom;
$fn$;
revoke all on function public.homonymes_base(uuid[]) from public, anon;
grant execute on function public.homonymes_base(uuid[]) to authenticated;
