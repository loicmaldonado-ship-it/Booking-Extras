-- « 📱 Notifications sur le téléphone » pour l'équipe (31/12/2026, demande de Loïc). Chaque personne active ses appareils
-- elle-même, depuis la cloche ; un passage par minute envoie ce qui est nouveau et pas encore vu, groupé.
-- Un appareil = une ligne. Pour chacune des trois sortes : est-elle voulue, jusqu'où elle a été traitée, et quand le
-- dernier envoi est parti (pour grouper au lieu d'enchaîner). Une sorte jamais voulue ne s'accumule pas.
create table if not exists public.equipe_appareils (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique check (endpoint like 'https://%' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) between 1 and 200),
  auth text not null check (char_length(auth) between 1 and 100),
  a_faire boolean not null default true,
  reponses boolean not null default true,
  equipe boolean not null default true,
  a_faire_jusqua timestamptz not null default now(),
  reponses_jusqua timestamptz not null default now(),
  equipe_jusqua timestamptz not null default now(),
  a_faire_envoye_le timestamptz,
  reponses_envoye_le timestamptz,
  equipe_envoye_le timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists equipe_appareils_profile_idx on public.equipe_appareils (profile_id);
alter table public.equipe_appareils enable row level security;
revoke all on table public.equipe_appareils from public, anon, authenticated;
grant all on public.equipe_appareils to service_role;

-- Heure d'ARRIVÉE sur le site d'une réponse : `created_at` porte l'heure du mail, antérieure à la relève (jusqu'à
-- plusieurs minutes). Sans elle, une réponse relevée après un passage lui échapperait.
alter table public.figurant_messages add column if not exists arrive_le timestamptz not null default now();
create index if not exists figurant_messages_arrivees_idx on public.figurant_messages (arrive_le) where sender = 'figurant';

-- Parmi ces comptes, ceux qui peuvent encore entrer sur le site (ni supprimés, ni suspendus) : la même règle que
-- session_equipe. Un compte suspendu ne reçoit plus rien, même si son téléphone est resté abonné.
create or replace function public.comptes_equipe_actifs(p_ids uuid[])
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select u.id from auth.users u
  where u.id = any (p_ids) and u.deleted_at is null and (u.banned_until is null or u.banned_until <= now());
$$;
revoke all on function public.comptes_equipe_actifs(uuid[]) from public, anon, authenticated;
grant execute on function public.comptes_equipe_actifs(uuid[]) to service_role;

notify pgrst, 'reload schema';
