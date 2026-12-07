-- Suppression de `aussi_comedien` (07/12/2026) : remplacée par `equipes_comedien` (migration 20261207000003).
-- Dernier rattrapage avant suppression : les fiches cochées entre-temps par une fenêtre restée sur l'ancienne
-- version deviennent privées aux équipes des projets où elles sont au casting, sinon à l'équipe du propriétaire.

update public.figurants f set equipes_comedien = e.equipes
from (
  select ce.figurant_id, array_agg(distinct coalesce(pr.comedien_pool_id, pr.id)) equipes
  from public.casting_entries ce
  join public.projets p on p.id = ce.projet_id
  join public.profiles pr on pr.id = p.owner_id
  group by ce.figurant_id
) e
where e.figurant_id = f.id and f.aussi_comedien and not f.est_comedien and f.equipes_comedien is null;

update public.figurants f
set equipes_comedien = array[(select coalesce(p.comedien_pool_id, p.id) from public.profiles p where p.is_owner order by p.created_at limit 1)]
where f.aussi_comedien and not f.est_comedien and f.equipes_comedien is null
  and exists (select 1 from public.profiles p where p.is_owner);

alter table public.figurants drop column if exists aussi_comedien;
