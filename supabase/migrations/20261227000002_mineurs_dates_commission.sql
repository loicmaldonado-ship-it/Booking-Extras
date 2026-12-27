-- Dates de commission DRIEETS modifiables depuis le site (27/12/2026, demande de Loïc) : elles ne sont plus écrites
-- dans le code. Liste commune à toutes les équipes (c'est le calendrier officiel), remplie ici avec l'année 2027.
create table public.minor_commission_dates (
 zone text not null check(zone in ('idf','92')),
 reunion date not null,
 butoir date not null,
 primary key(zone,reunion),
 check(butoir<reunion)
);
alter table public.minor_commission_dates enable row level security;
revoke all on table public.minor_commission_dates from public,anon,authenticated;
grant select,insert,update,delete on table public.minor_commission_dates to service_role;

-- Dernier calendrier officiel pris en compte (adresse du fichier sur le site de la DRIEETS) : sert au bouton
-- « Chercher un nouveau calendrier » pour dire s'il y en a un plus récent.
create table public.minor_commission_calendar (
 id boolean primary key default true check(id),
 url text not null,
 updated_at timestamptz not null default now()
);
alter table public.minor_commission_calendar enable row level security;
revoke all on table public.minor_commission_calendar from public,anon,authenticated;
grant select,insert,update on table public.minor_commission_calendar to service_role;
insert into public.minor_commission_calendar(url) values('https://idf.drieets.gouv.fr/sites/dreets-idf/files/2026-09/CALENDRIER%20des%20commission%20enfants%20du%20spectacle%202027.pdf');

insert into public.minor_commission_dates(zone,reunion,butoir) values
 ('idf','2027-01-07','2026-12-01'),('idf','2027-02-04','2027-01-04'),('idf','2027-03-04','2027-02-01'),('idf','2027-04-01','2027-03-01'),
 ('idf','2027-05-13','2027-04-01'),('idf','2027-06-10','2027-05-03'),('idf','2027-07-08','2027-06-01'),('idf','2027-09-09','2027-07-01'),
 ('idf','2027-10-07','2027-09-01'),('idf','2027-11-04','2027-10-04'),('idf','2027-12-02','2027-11-02'),
 ('92','2027-01-05','2026-12-01'),('92','2027-02-02','2027-01-04'),('92','2027-03-02','2027-02-01'),('92','2027-03-30','2027-03-01'),
 ('92','2027-05-11','2027-04-01'),('92','2027-06-08','2027-05-03'),('92','2027-07-06','2027-06-01'),('92','2027-09-07','2027-07-01'),
 ('92','2027-10-05','2027-09-01'),('92','2027-11-02','2027-10-04'),('92','2027-11-30','2027-11-02');

-- Remplace d'un seul geste toutes les dates d'une année (les deux colonnes), et note le calendrier pris en compte.
create or replace function public.save_minor_commission_dates(p_year int,p_rows jsonb,p_url text)
returns void language plpgsql security invoker set search_path='' as $fn$
begin
 if p_year is null or p_year<2026 or p_year>2100 or jsonb_typeof(p_rows)<>'array' then raise exception 'Calendrier invalide'; end if;
 if exists(select 1 from jsonb_array_elements(p_rows) r where extract(year from (r->>'reunion')::date)<>p_year) then raise exception 'Une réunion est hors de l''année'; end if;
 delete from public.minor_commission_dates where extract(year from reunion)=p_year;
 insert into public.minor_commission_dates(zone,reunion,butoir)
 select r->>'zone',(r->>'reunion')::date,(r->>'butoir')::date from jsonb_array_elements(p_rows) r;
 if p_url is not null then
  insert into public.minor_commission_calendar(id,url) values(true,p_url) on conflict(id) do update set url=excluded.url,updated_at=now();
 end if;
end $fn$;
revoke all on function public.save_minor_commission_dates(int,jsonb,text) from public,anon,authenticated;
grant execute on function public.save_minor_commission_dates(int,jsonb,text) to service_role;
notify pgrst,'reload schema';
