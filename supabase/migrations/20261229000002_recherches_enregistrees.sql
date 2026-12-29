-- Recherches enregistrées de la Base Profils (29/12/2026) : chaque membre de l'équipe garde ses combinaisons de
-- critères sous un nom (« Hommes 40-60 Paris ») et les relance d'un clic, sur n'importe lequel de ses appareils.
-- `requete` = les critères de l'adresse de la page, sans la vue ni le numéro de page.
create table if not exists public.recherches_enregistrees (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  nom text not null check (char_length(nom) between 1 and 60),
  requete text not null check (char_length(requete) between 1 and 1500),
  created_at timestamptz not null default now()
);
create index if not exists recherches_enregistrees_profile_idx on public.recherches_enregistrees (profile_id, created_at);

-- Aucune politique : la table n'est lue et écrite que par les actions serveur, qui vérifient le compte connecté.
alter table public.recherches_enregistrees enable row level security;
grant all on public.recherches_enregistrees to service_role;
