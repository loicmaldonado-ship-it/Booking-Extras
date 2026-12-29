-- Listes de profils (29/12/2026) : l'équipe range des profils dans des listes nommées (« Habitués », « Bons en
-- époque », « À rappeler »), retrouvables dans la Base Profils. Une liste appartient à une équipe (même clé que les
-- modèles de messages : la base privée de la cheffe, sinon son compte) ; un profil peut être dans plusieurs listes.
create table if not exists public.listes_profils (
  id uuid primary key default gen_random_uuid(),
  equipe_id uuid not null,
  nom text not null check (char_length(nom) between 1 and 60),
  cree_par uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
-- Pas deux listes du même nom dans une équipe (sans tenir compte des majuscules).
create unique index if not exists listes_profils_equipe_nom_key on public.listes_profils (equipe_id, lower(nom));

create table if not exists public.liste_profils_membres (
  liste_id uuid not null references public.listes_profils(id) on delete cascade,
  figurant_id uuid not null references public.figurants(id) on delete cascade,
  ajoute_par uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (liste_id, figurant_id)
);
create index if not exists liste_profils_membres_figurant_idx on public.liste_profils_membres (figurant_id);

-- Aucune politique : les deux tables ne sont lues et écrites que par le serveur, qui vérifie le compte et l'équipe.
alter table public.listes_profils enable row level security;
alter table public.liste_profils_membres enable row level security;
grant all on public.listes_profils to service_role;
grant all on public.liste_profils_membres to service_role;
