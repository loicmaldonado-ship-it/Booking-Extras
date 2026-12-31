-- « 👀 Pas encore regardée » (31/12/2026) : qui, dans l'équipe, a déjà ouvert quelle selftape. Chacun·e a son suivi.
-- `envoi_du` = la date d'envoi de la selftape ouverte : si la personne renvoie une nouvelle version, elle redevient
-- « à regarder » toute seule.
create table if not exists public.casting_selftapes_vues (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  entry_id uuid not null references public.casting_entries(id) on delete cascade,
  envoi_du timestamptz not null,
  vu_le timestamptz not null default now(),
  primary key (profile_id, entry_id)
);
create index if not exists casting_selftapes_vues_entry_idx on public.casting_selftapes_vues (entry_id);

alter table public.casting_selftapes_vues enable row level security;
revoke all on public.casting_selftapes_vues from public, anon, authenticated;
grant all on public.casting_selftapes_vues to service_role;

-- Tout ce qui est déjà arrivé compte comme regardé : le jour de la mise en ligne, personne ne voit cent selftapes
-- « à regarder » d'un coup.
insert into public.casting_selftapes_vues (profile_id, entry_id, envoi_du)
select p.id, e.id, e.submitted_at
from public.casting_entries e
cross join public.profiles p
where e.submitted_at is not null
on conflict do nothing;
