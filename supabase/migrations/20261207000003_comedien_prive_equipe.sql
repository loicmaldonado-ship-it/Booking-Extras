-- Comédien·ne privé·e à l'équipe (07/12/2026, demande de Loïc).
--
-- Une fiche de figurant·e avec compte que ton équipe a castée comme comédien·ne devient privée à ton équipe :
-- les autres équipes ne la voient plus dans la base commune (ni fiche, ni coordonnées, ni agent, ni badge).
-- Elles la voient toujours si elle est liée à un de leurs projets (candidature à leur annonce, booking, casting,
-- essayage) : c'est la personne ou leur propre travail qui les relie.
--
-- `equipes_comedien` : les équipes (clé = comedien_pool_id ?? id de la cheffe) qui l'ont castée comme comédien·ne.
-- NULL = fiche de la base commune. Remplace `aussi_comedien` (gardée le temps du déploiement, supprimée ensuite).

alter table public.figurants add column if not exists equipes_comedien uuid[];
create index if not exists figurants_equipes_comedien_idx on public.figurants using gin (equipes_comedien);

-- Équipe de la session du personnel (même clé que la base privée des comédien·nes).
create or replace function public.equipe_session()
returns uuid language sql stable security definer set search_path = '' as $fn$
  select coalesce((select p.comedien_pool_id from public.profiles p where p.id = auth.uid()), auth.uid());
$fn$;
revoke all on function public.equipe_session() from public, anon;
grant execute on function public.equipe_session() to authenticated, service_role;

-- Reprise : les fiches « aussi comédien·ne » deviennent privées aux équipes des projets où elles sont au casting ;
-- sans casting retrouvé, à l'équipe du compte propriétaire.
update public.figurants f set equipes_comedien = e.equipes
from (
  select ce.figurant_id, array_agg(distinct coalesce(pr.comedien_pool_id, pr.id)) equipes
  from public.casting_entries ce
  join public.projets p on p.id = ce.projet_id
  join public.profiles pr on pr.id = p.owner_id
  group by ce.figurant_id
) e
where e.figurant_id = f.id and f.aussi_comedien and not f.est_comedien;

update public.figurants f
set equipes_comedien = array[(select coalesce(p.comedien_pool_id, p.id) from public.profiles p where p.is_owner order by p.created_at limit 1)]
where f.aussi_comedien and not f.est_comedien and f.equipes_comedien is null
  and exists (select 1 from public.profiles p where p.is_owner);

-- Marquer / retirer une équipe (appelé par le serveur seulement : sinon n'importe quel compte pourrait cacher
-- une fiche aux autres équipes).
create or replace function public.marquer_comedien_equipe(p_figurant uuid, p_equipe uuid, p_oui boolean default true)
returns void language sql security definer set search_path = '' as $fn$
  update public.figurants
  set equipes_comedien = case
    when p_oui then (select array_agg(distinct x) from unnest(coalesce(equipes_comedien, '{}'::uuid[]) || p_equipe) x)
    else nullif(array_remove(equipes_comedien, p_equipe), '{}'::uuid[])
  end
  where id = p_figurant and not est_comedien and p_equipe is not null;
$fn$;
revoke all on function public.marquer_comedien_equipe(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.marquer_comedien_equipe(uuid, uuid, boolean) to service_role;

-- Lecture : la base commune ne montre plus les fiches privées d'une autre équipe.
drop policy if exists "figurants read scope" on public.figurants;
create policy "figurants read scope" on public.figurants for select to authenticated
using (
  exists (select 1 from public.profiles p where p.id = auth.uid())
  and (
    public.is_owner()
    or (est_comedien and comedien_pool_id = coalesce(
        (select p.comedien_pool_id from public.profiles p where p.id = auth.uid()), auth.uid()))
    or (not est_comedien and (
        (acces_compte and public.voit_base_profils()
          and (equipes_comedien is null or public.equipe_session() = any (equipes_comedien)))
        or (temporaire_projet_id is not null and public.has_projet_access(temporaire_projet_id))
        or exists (select 1 from public.bookings b where b.figurant_id = figurants.id and public.has_projet_access(b.projet_id))
        or exists (select 1 from public.casting_entries c where c.figurant_id = figurants.id and public.has_projet_access(c.projet_id))
        or exists (select 1 from public.essayages e where e.figurant_id = figurants.id and public.has_projet_access(e.projet_id))
        or exists (select 1 from public.candidatures ca join public.annonces a on a.id = ca.annonce_id
                   where ca.figurant_id = figurants.id and public.has_projet_access(a.projet_id))
        or exists (select 1 from public.candidature_partenaires cp
                   join public.candidatures ca on ca.id = cp.candidature_id
                   join public.annonces a on a.id = ca.annonce_id
                   where cp.figurant_id = figurants.id and public.has_projet_access(a.projet_id))
      )
    )
  )
);

-- Listes de choix (noms seuls) et rattachement à un projet : pas les fiches privées d'une autre équipe.
create or replace function public.figurant_choisissable(fid uuid)
returns boolean language sql stable security definer set search_path = '' as $fn$
  select public.staff_session_is_current()
    and exists (select 1 from public.profiles p where p.id = auth.uid())
    and exists (select 1 from public.figurants f where f.id = fid and f.acces_compte and not f.est_comedien
                and (f.equipes_comedien is null or public.equipe_session() = any (f.equipes_comedien)));
$fn$;

create or replace function public.figurants_choix(p_ids uuid[] default null)
returns table (id uuid, prenom text, nom text, date_naissance date)
language sql stable security definer set search_path = '' as $fn$
  select f.id, f.prenom, f.nom,
         case when f.date_naissance > current_date - interval '18 years' then f.date_naissance end
  from public.figurants f
  where public.staff_session_is_current()
    and exists (select 1 from public.profiles p where p.id = auth.uid())
    and f.acces_compte and not f.est_comedien
    and (f.equipes_comedien is null or public.equipe_session() = any (f.equipes_comedien))
    and (p_ids is null or f.id = any (p_ids))
  order by f.nom, f.prenom;
$fn$;

-- Garde-fou des doublons : une autre équipe qui ne voit pas la fiche (privée à une autre équipe) peut créer sa
-- propre fiche comédien·ne, qui reste dans sa base privée.
create or replace function public.refuser_fiche_comedien_doublon()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and new.email is not distinct from old.email and new.est_comedien is not distinct from old.est_comedien then
    return new;
  end if;
  if new.est_comedien and new.email is not null and btrim(new.email) <> '' and exists (
    select 1 from public.figurants f
    where f.id <> new.id and f.acces_compte and not f.est_comedien and lower(f.email) = lower(btrim(new.email))
      and (f.equipes_comedien is null or new.comedien_pool_id = any (f.equipes_comedien))
  ) then
    raise exception 'Cette personne a déjà une fiche avec compte : ferme et rouvre l''appli, puis recommence.'
      using errcode = 'P0001', hint = 'fiche_avec_compte';
  end if;
  return new;
end;
$$;
