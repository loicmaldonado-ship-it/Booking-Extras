-- Couples posés par l'équipe (30/12/2026, Loïc : « une option où on peut mettre nous les couples aussi »).
-- Jusqu'ici un couple venait seulement d'une candidature à deux (candidature_partenaires). Ici, l'équipe relie
-- elle-même deux personnes d'un projet depuis Bookings : cartes côte à côte, et avertissement quand l'une des deux
-- manque dans une journée.
create table if not exists public.projet_couples (
  id uuid primary key default gen_random_uuid(),
  projet_id uuid not null references public.projets(id) on delete cascade,
  figurant_a_id uuid not null references public.figurants(id) on delete cascade,
  figurant_b_id uuid not null references public.figurants(id) on delete cascade,
  cree_par uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint projet_couples_deux_personnes check (figurant_a_id <> figurant_b_id)
);

-- Une personne n'est que dans un couple par projet (dans un sens comme dans l'autre : l'action le vérifie aussi).
create unique index if not exists projet_couples_a_key on public.projet_couples (projet_id, figurant_a_id);
create unique index if not exists projet_couples_b_key on public.projet_couples (projet_id, figurant_b_id);

-- Lue et écrite par le serveur seulement (actions vérifiées) : aucune règle d'accès pour les comptes.
alter table public.projet_couples enable row level security;
grant all on public.projet_couples to service_role;
