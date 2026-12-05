-- Disponibilités d'une annonce, une ligne par candidat·e (au lieu d'une ligne par jour et par personne : 83 000 lignes pour
-- « Heureux Gagnants », lues 1000 par 1000). Chaque jour est renvoyé par sa position (à partir de 1) dans la liste
-- p_dates donnée par l'appelant, ce qui garde la réponse très petite.
-- Réservée au serveur (service_role) : la page de candidatures vérifie déjà l'accès à l'annonce.
create or replace function public.dispos_par_candidature(p_annonce_id uuid, p_dates uuid[])
returns table (candidature_id uuid, positions int[])
language sql stable security definer set search_path = '' as $fn$
  with dates as (
    select t.id, t.rn::int as rn from unnest(p_dates) with ordinality as t(id, rn)
  )
  select d.candidature_id, array_agg(dates.rn)
  from public.candidature_disponibilites d
  join dates on dates.id = d.annonce_date_id
  join public.candidatures c on c.id = d.candidature_id and c.annonce_id = p_annonce_id
  where d.disponible
  group by d.candidature_id
  order by d.candidature_id;
$fn$;
revoke all on function public.dispos_par_candidature(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.dispos_par_candidature(uuid, uuid[]) to service_role;
