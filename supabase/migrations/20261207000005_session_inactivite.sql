-- Session de l'équipe : 1 h SANS ACTIVITÉ au lieu d'1 h après la connexion (07/12/2026, demande de Mathieu).
--
-- Avant : coupée 1 h après la connexion, même en plein travail. Maintenant : chaque geste dans l'appli (clic, frappe,
-- défilement) est signalé au serveur (au plus toutes les 2 min, via public.marquer_activite_staff) ; la session
-- reste valide tant que la dernière activité date de moins d'1 h. Les sondes automatiques (cloche, présence,
-- vérification de session) ne comptent pas : un onglet ouvert sans personne devant expire toujours.

create table if not exists public.staff_sessions_activite (
  session_id uuid primary key,
  user_id uuid not null,
  derniere_activite timestamptz not null default now()
);
alter table public.staff_sessions_activite enable row level security;
-- Aucune règle : lecture et écriture uniquement via les fonctions ci-dessous (security definer).
revoke all on public.staff_sessions_activite from public, anon, authenticated;
grant select, insert, update, delete on public.staff_sessions_activite to service_role;

-- SECURITY DEFINER nécessaire pour lire auth.sessions ; seuls le sujet et la session du JWT signé de l'appelant
-- sont recherchés, aucune entrée paramétrable.
create or replace function public.staff_session_is_current()
returns boolean language sql stable security definer set search_path='' as $fn$
 select exists(
  select 1 from auth.sessions s
  left join public.staff_sessions_activite a on a.session_id = s.id and a.user_id = s.user_id
  where s.user_id=auth.uid()
   and s.id::text=(auth.jwt()->>'session_id')
   and greatest(s.created_at, coalesce(a.derniere_activite, s.created_at)) > now()-interval '1 hour'
   and (s.not_after is null or s.not_after>now())
 );
$fn$;
revoke all on function public.staff_session_is_current() from public,anon;
grant execute on function public.staff_session_is_current() to authenticated;

-- Signale une activité de la session en cours. Sans effet si elle a déjà expiré (on ne ranime pas une session
-- coupée : il faut redonner son mot de passe).
create or replace function public.marquer_activite_staff()
returns boolean language plpgsql volatile security definer set search_path='' as $fn$
declare sid uuid;
begin
  if not public.staff_session_is_current() then return false; end if;
  sid := (auth.jwt()->>'session_id')::uuid;
  insert into public.staff_sessions_activite (session_id, user_id, derniere_activite)
  values (sid, auth.uid(), now())
  on conflict (session_id) do update set derniere_activite = now()
    where public.staff_sessions_activite.user_id = auth.uid();
  delete from public.staff_sessions_activite where derniere_activite < now() - interval '2 days';
  return true;
end;
$fn$;
revoke all on function public.marquer_activite_staff() from public, anon;
grant execute on function public.marquer_activite_staff() to authenticated;
