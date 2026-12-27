-- Mineurs / DRIEETS (27/12/2026, recette de Mathieu et Loïc) : la période de tournage et la date de commission se
-- règlent une fois pour le projet, plus dossier par dossier. Les dossiers gardent leurs colonnes (le contrôle de
-- booking les lit) : l'enregistrement des réglages les recopie dans tous les dossiers du projet, d'un seul geste.
create table public.minor_project_settings (
 projet_id uuid primary key references public.projets(id) on delete cascade,
 tournage_debut date, tournage_fin date, commission_date date,
 updated_at timestamptz not null default now(),
 check(tournage_fin is null or tournage_debut is null or tournage_fin>=tournage_debut)
);
alter table public.minor_project_settings enable row level security;
revoke all on table public.minor_project_settings from public,anon,authenticated;
grant select,insert,update,delete on table public.minor_project_settings to service_role;

-- Projets qui ont déjà des dossiers : on reprend les dates du dossier le plus ancien qui en porte.
insert into public.minor_project_settings(projet_id,tournage_debut,tournage_fin,commission_date)
select distinct on (projet_id) projet_id,tournage_debut,tournage_fin,commission_date
from public.minor_dossiers
where tournage_debut is not null or tournage_fin is not null or commission_date is not null
order by projet_id,created_at;

create or replace function public.save_minor_project_settings(p_project uuid,p_start date,p_end date,p_commission date)
returns void language plpgsql security invoker set search_path='' as $fn$
begin
 if p_project is null or (p_start is not null and p_end is not null and p_end<p_start) then raise exception 'Période invalide'; end if;
 insert into public.minor_project_settings(projet_id,tournage_debut,tournage_fin,commission_date)
 values(p_project,p_start,p_end,p_commission)
 on conflict(projet_id) do update set tournage_debut=excluded.tournage_debut,tournage_fin=excluded.tournage_fin,commission_date=excluded.commission_date,updated_at=now();
 update public.minor_dossiers set tournage_debut=p_start,tournage_fin=p_end,commission_date=p_commission where projet_id=p_project;
end $fn$;
revoke all on function public.save_minor_project_settings(uuid,date,date,date) from public,anon,authenticated;
grant execute on function public.save_minor_project_settings(uuid,date,date,date) to service_role;
notify pgrst,'reload schema';
