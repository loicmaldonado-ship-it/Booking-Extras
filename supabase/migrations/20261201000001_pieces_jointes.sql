-- Pièces jointes (PDF, photos) rattachées à un modèle de message ou à la convocation d'une journée
-- (ex. moodboard costumes). Les fichiers sont dans un bucket privé ; la table n'est lue et écrite
-- que par le serveur (service_role), comme les autres tables serveur (20261024132303).
-- Stockage éphémère : une pièce expire 21 jours après son dernier envoi (ou 21 jours après son ajout si elle
-- n'a jamais été envoyée) ; une tâche quotidienne supprime les pièces expirées et leurs fichiers.
-- `token` : lien de téléchargement non devinable (/piece/<token>), joint aux textos et aux messages
-- de l'espace de la personne, qui ne peuvent pas porter de fichier.
begin;

create table if not exists public.pieces_jointes (
  id uuid primary key default gen_random_uuid(),
  template_id uuid references public.message_templates(id) on delete cascade,
  journee_id uuid references public.journees(id) on delete cascade,
  nom text not null check (char_length(nom) between 1 and 200),
  chemin text not null,
  mime text not null check (mime in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  taille integer not null check (taille > 0),
  ordre integer not null default 0,
  token text not null unique default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  expire_le timestamptz not null default now() + interval '21 days',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint pieces_jointes_une_cible check ((template_id is not null)::int + (journee_id is not null)::int = 1)
);

create index if not exists pieces_jointes_template_idx on public.pieces_jointes(template_id) where template_id is not null;
create index if not exists pieces_jointes_expire_idx on public.pieces_jointes(expire_le);
create index if not exists pieces_jointes_journee_idx on public.pieces_jointes(journee_id) where journee_id is not null;

alter table public.pieces_jointes enable row level security;
revoke all on table public.pieces_jointes from public, anon, authenticated;
grant select, insert, update, delete on table public.pieces_jointes to service_role;

insert into storage.buckets (id, name, public)
values ('pieces-messages', 'pieces-messages', false)
on conflict (id) do nothing;

-- Fichiers du bucket sans ligne (modèle, journée ou projet supprimé en cascade) : repérés par le nettoyage de nuit.
-- Un délai d'un jour évite d'emporter un fichier dont la ligne est en cours de création.
create or replace function public.pieces_fichiers_orphelins()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select o.name
  from storage.objects o
  where o.bucket_id = 'pieces-messages'
    and o.created_at < now() - interval '1 day'
    and not exists (select 1 from public.pieces_jointes p where p.chemin = o.name)
  limit 200;
$$;
revoke all on function public.pieces_fichiers_orphelins() from public, anon, authenticated;
grant execute on function public.pieces_fichiers_orphelins() to service_role;

commit;
