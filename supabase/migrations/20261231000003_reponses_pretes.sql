-- Réponses toutes prêtes (31/12/2026) : les phrases de chaque membre de l'équipe, proposées sous le message reçu.
-- Pas de ligne = les phrases de départ du site.
create table if not exists public.reponses_pretes (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  phrases text[] not null check (cardinality(phrases) <= 12),
  updated_at timestamptz not null default now()
);
alter table public.reponses_pretes enable row level security;
revoke all on public.reponses_pretes from public, anon, authenticated;
grant all on public.reponses_pretes to service_role;
