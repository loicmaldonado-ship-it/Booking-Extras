-- Bac des vidéos d'une journée de casting présentiel (10/12/2026, Loïc) : la cheffe dépose d'un coup les vidéos
-- tournées pendant la journée (depuis l'iPhone), une personne de l'équipe (ex. Jodie) les range ensuite dans la carte
-- du bon profil. L'heure de tournage, lue dans la vidéo, sert à proposer le profil du créneau correspondant.
-- Les fichiers sont dans un stockage privé à part, « casting-presentiel-bac », sous <journee_id>/ : tant qu'elle
-- n'est pas rangée, une vidéo n'appartient à aucun profil (le stockage « casting-videos » n'accepte, par sécurité RGPD,
-- que des fichiers rangés sous l'id d'un profil). Ranger = déplacer le fichier dans « casting-videos » sous le dossier
-- du profil, et supprimer la ligne du bac.
create table if not exists public.casting_presentiel_videos_bac (
  id uuid primary key default gen_random_uuid(),
  projet_id uuid not null references public.projets (id) on delete cascade,
  journee_id uuid not null references public.casting_presentiel_journees (id) on delete cascade,
  storage_path text not null unique,
  nom_fichier text,
  filmee_le timestamptz,
  octets bigint,
  ajoute_par uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists casting_presentiel_videos_bac_journee_idx on public.casting_presentiel_videos_bac (journee_id, filmee_le);

-- Lue et écrite seulement par le serveur (client admin) : aucune règle pour les comptes connectés.
alter table public.casting_presentiel_videos_bac enable row level security;
grant select, insert, update, delete on table public.casting_presentiel_videos_bac to service_role;

-- Stockage privé du bac (lecture par URL signée, écriture par URL d'envoi signée préparée côté serveur). 2 Go par
-- fichier, comme les vidéos de casting.
insert into storage.buckets (id, name, public, file_size_limit)
values ('casting-presentiel-bac', 'casting-presentiel-bac', false, 2147483648)
on conflict (id) do nothing;
