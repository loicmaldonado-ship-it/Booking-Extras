-- Propositions de tenues (chantier 6, 05/12/2026).
--
-- Depuis une journée de Bookings, l'équipe demande à des figurant·es de proposer leurs tenues du jour : chacun·e
-- reçoit un message avec un lien personnel (sans compte), y voit le moodboard et dépose au moins N photos.
-- L'équipe costume suit tout le projet par un lien partagé sans compte (type « tenues ») : elle valide chaque photo,
-- met un avertissement (« à revoir ») et écrit à la personne. Tout passe par le serveur (service_role) ; aucune
-- lecture directe depuis le navigateur.

-- 1) Une demande = une personne, une journée d'un projet. Le jeton est son lien personnel.
create table public.tenue_demandes (
  id uuid primary key default gen_random_uuid(),
  projet_id uuid not null references public.projets (id) on delete cascade,
  figurant_id uuid not null references public.figurants (id) on delete cascade,
  booking_id uuid references public.bookings (id) on delete set null,
  date date not null,
  token uuid not null unique default gen_random_uuid(),
  minimum int not null default 3 check (minimum between 1 and 10),
  consigne text check (consigne is null or length(consigne) <= 2000),
  -- Plus de dépôt possible (l'équipe a clos la demande) ; les photos restent visibles.
  close boolean not null default false,
  envoyee_le timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (projet_id, figurant_id, date)
);
create index tenue_demandes_projet_date_idx on public.tenue_demandes (projet_id, date);
create index tenue_demandes_figurant_idx on public.tenue_demandes (figurant_id);

-- 2) Photos déposées. statut : a_voir (pas encore regardée), validee, a_revoir (avertissement de l'équipe costume).
create table public.tenue_photos (
  id uuid primary key default gen_random_uuid(),
  demande_id uuid not null references public.tenue_demandes (id) on delete cascade,
  projet_id uuid not null references public.projets (id) on delete cascade,
  storage_path text not null unique,
  legende text check (legende is null or length(legende) <= 300),
  statut text not null default 'a_voir' check (statut in ('a_voir', 'validee', 'a_revoir')),
  avis text check (avis is null or length(avis) <= 1000),
  avis_par text check (avis_par is null or length(avis_par) <= 80),
  traite_le timestamptz,
  created_at timestamptz not null default now()
);
create index tenue_photos_demande_idx on public.tenue_photos (demande_id, created_at);

-- 3) Fil d'échanges d'une demande (figurant·e ↔ équipe costume / équipe casting).
create table public.tenue_messages (
  id uuid primary key default gen_random_uuid(),
  demande_id uuid not null references public.tenue_demandes (id) on delete cascade,
  projet_id uuid not null references public.projets (id) on delete cascade,
  auteur text not null check (auteur in ('figurant', 'costume', 'equipe')),
  nom text check (nom is null or length(nom) <= 80),
  corps text not null check (length(btrim(corps)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index tenue_messages_demande_idx on public.tenue_messages (demande_id, created_at);

-- 4) Moodboard : images d'ambiance d'une journée (date) ou de tout le projet (date nulle).
create table public.tenue_moodboard (
  id uuid primary key default gen_random_uuid(),
  projet_id uuid not null references public.projets (id) on delete cascade,
  date date,
  storage_path text not null unique,
  created_at timestamptz not null default now()
);
create index tenue_moodboard_projet_idx on public.tenue_moodboard (projet_id, date);

alter table public.tenue_demandes enable row level security;
alter table public.tenue_photos enable row level security;
alter table public.tenue_messages enable row level security;
alter table public.tenue_moodboard enable row level security;
create policy "scoped by projet" on public.tenue_demandes for all to authenticated
  using (public.has_projet_access(projet_id)) with check (public.has_projet_access(projet_id));
create policy "scoped by projet" on public.tenue_photos for all to authenticated
  using (public.has_projet_access(projet_id)) with check (public.has_projet_access(projet_id));
create policy "scoped by projet" on public.tenue_messages for all to authenticated
  using (public.has_projet_access(projet_id)) with check (public.has_projet_access(projet_id));
create policy "scoped by projet" on public.tenue_moodboard for all to authenticated
  using (public.has_projet_access(projet_id)) with check (public.has_projet_access(projet_id));
grant all on public.tenue_demandes, public.tenue_photos, public.tenue_messages, public.tenue_moodboard to service_role, authenticated;

-- 5) Lien partagé de l'équipe costume.
alter table public.partage_liens drop constraint if exists partage_liens_type_check;
alter table public.partage_liens add constraint partage_liens_type_check
  check (type in ('documents', 'essayages', 'casting', 'tenues'));

-- 6) Photos (tenues et moodboard) : privé, lu et écrit seulement par le serveur.
insert into storage.buckets (id, name, public, file_size_limit)
values ('tenues', 'tenues', false, 10485760)
on conflict (id) do nothing;

-- 7) Suivi du lien costume (qui consulte, commentaires avec l'équipe), comme les autres liens partagés.
alter table public.partage_visites drop constraint if exists partage_visites_lien_type_check;
alter table public.partage_visites add constraint partage_visites_lien_type_check
  check (lien_type in ('validation', 'casting', 'documents', 'essayages', 'journee', 'tenues'));
alter table public.partage_commentaires drop constraint if exists partage_commentaires_lien_type_check;
alter table public.partage_commentaires add constraint partage_commentaires_lien_type_check
  check (lien_type in ('validation', 'casting', 'documents', 'essayages', 'journee', 'tenues'));
