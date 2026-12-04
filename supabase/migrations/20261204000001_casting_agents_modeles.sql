-- Messages envoyés aux agents (lien de propositions) : chaque envoi est gardé comme modèle de l'équipe.
-- Le dernier message du projet sert de point de départ au prochain envoi (il ne revient plus au texte
-- par défaut), et les anciens restent réutilisables depuis la page Casting › Agents.
-- Même règle que les autres tables serveur : lecture et écriture par le serveur seulement (service_role).
begin;

create table if not exists public.casting_agents_modeles (
  id uuid primary key default gen_random_uuid(),
  -- Équipe propriétaire (même clé que les modèles de messages : comedien_pool_id, sinon l'id de la cheffe).
  equipe_id uuid not null references public.profiles(id) on delete cascade,
  projet_id uuid references public.projets(id) on delete set null,
  nom text not null,
  sujet text not null,
  corps text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists casting_agents_modeles_projet_idx on public.casting_agents_modeles (projet_id, updated_at desc);
create index if not exists casting_agents_modeles_equipe_idx on public.casting_agents_modeles (equipe_id, updated_at desc);

alter table public.casting_agents_modeles enable row level security;
revoke all on table public.casting_agents_modeles from public, anon, authenticated;
grant select, insert, update, delete on table public.casting_agents_modeles to service_role;

commit;
