-- D'où vient chaque profil du Casting et du Présentiel (08/12/2026, demande de Loïc) : « Proposé par » (agent) existait
-- seulement dans les notes ; on garde maintenant qui l'a ajouté (Mathieu, Loïc…) et comment.
--
-- casting_entries.origine : 'equipe' (ajouté par l'équipe, depuis la base, une candidature ou Booking),
--   'ajout_rapide' (profil sans compte créé par l'équipe), 'agent' (proposé par un agent), 'lien' (inscrit·e via le
--   lien du rôle). Null pour les entrées d'avant (l'affichage se rabat sur la candidature ou le booking d'origine).
-- ajoute_par : le compte de l'équipe qui l'a ajouté (null pour un agent ou le lien du rôle).

alter table public.casting_entries
  add column if not exists ajoute_par uuid references public.profiles(id) on delete set null,
  add column if not exists origine text;

alter table public.casting_entries drop constraint if exists casting_entries_origine_check;
alter table public.casting_entries
  add constraint casting_entries_origine_check check (origine is null or origine in ('equipe', 'ajout_rapide', 'agent', 'lien'));

alter table public.casting_presentiel_entries
  add column if not exists ajoute_par uuid references public.profiles(id) on delete set null;

-- Rétroactif : les profils déjà entrés par une proposition d'agent.
update public.casting_entries e
set origine = 'agent'
from public.casting_propositions_agents p
where p.entry_id = e.id and e.origine is null;
