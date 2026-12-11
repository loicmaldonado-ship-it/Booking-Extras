-- Chat interne de l'équipe (11/12/2026, demande de Loïc) : « un chat interne de l'équipe », en fenêtre volante en bas
-- à droite, avec un fil « Général » pour l'équipe et un fil par projet.
--
-- Un message appartient à UN fil : celui de l'équipe (equipe_id = comedien_pool_id de l'auteur, sinon son propre id,
-- comme pour les modèles de messages) ou celui d'un projet (visible de toutes les personnes qui ont accès au projet).
-- Les deux tables ne sont lues et écrites que par le serveur (clé de service), qui vérifie l'accès au fil : aucune
-- règle d'accès directe, comme pour `notifications`.

create table public.equipe_messages (
  id uuid primary key default gen_random_uuid(),
  equipe_id uuid,
  projet_id uuid references public.projets (id) on delete cascade,
  auteur_id uuid references public.profiles (id) on delete set null,
  texte text not null check (char_length(btrim(texte)) between 1 and 2000),
  created_at timestamptz not null default now(),
  constraint equipe_messages_un_seul_fil check ((equipe_id is null) <> (projet_id is null))
);
create index equipe_messages_projet_idx on public.equipe_messages (projet_id, created_at desc) where projet_id is not null;
create index equipe_messages_equipe_idx on public.equipe_messages (equipe_id, created_at desc) where equipe_id is not null;

alter table public.equipe_messages enable row level security;
revoke all on public.equipe_messages from anon, authenticated;
grant all on public.equipe_messages to service_role;

-- Ce que chaque personne a déjà vu : un repère par fil de discussion (« chat:<fil> ») et par tableau d'activité
-- (« activite:<fil> »). Sert à compter les nouveautés et à déplier la fenêtre quand un message arrive.
create table public.equipe_vues (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  cle text not null check (char_length(cle) between 1 and 60),
  vu_at timestamptz not null default now(),
  primary key (profile_id, cle)
);

alter table public.equipe_vues enable row level security;
revoke all on public.equipe_vues from anon, authenticated;
grant all on public.equipe_vues to service_role;
