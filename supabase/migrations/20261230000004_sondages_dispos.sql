-- Sondage de disponibilités (30/12/2026, Loïc) : l'équipe demande à des profils s'ils sont libres à des dates précises
-- (raccord, jours qui s'ajoutent). Chacun reçoit un lien personnel, coche ses jours, et les réponses reviennent
-- rangées par date dans Bookings.
create table if not exists public.sondages_dispos (
  id uuid primary key default gen_random_uuid(),
  projet_id uuid not null references public.projets (id) on delete cascade,
  dates date[] not null check (cardinality(dates) between 1 and 31),
  -- Phrase libre ajoutée au mail (facultative).
  message text check (message is null or char_length(message) <= 600),
  cree_par uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists sondages_dispos_projet_idx on public.sondages_dispos (projet_id, created_at desc);

create table if not exists public.sondage_dispos_destinataires (
  id uuid primary key default gen_random_uuid(),
  sondage_id uuid not null references public.sondages_dispos (id) on delete cascade,
  figurant_id uuid not null references public.figurants (id) on delete cascade,
  -- Lien personnel de réponse : /sondage/<token>.
  token uuid not null unique default gen_random_uuid(),
  envoye_le timestamptz,
  erreur text,
  relances integer not null default 0,
  repondu_le timestamptz,
  -- Les dates du sondage où la personne s'est dite disponible (vide tant qu'elle n'a pas répondu, ou si aucune).
  dispos date[] not null default '{}',
  unique (sondage_id, figurant_id)
);
create index if not exists sondage_dispos_destinataires_figurant_idx on public.sondage_dispos_destinataires (figurant_id);

-- Tables lues et écrites par le serveur seulement (accès au projet vérifié dans le code).
alter table public.sondages_dispos enable row level security;
alter table public.sondage_dispos_destinataires enable row level security;
revoke all on table public.sondages_dispos from public, anon, authenticated;
revoke all on table public.sondage_dispos_destinataires from public, anon, authenticated;
grant all on public.sondages_dispos to service_role;
grant all on public.sondage_dispos_destinataires to service_role;

notify pgrst, 'reload schema';
