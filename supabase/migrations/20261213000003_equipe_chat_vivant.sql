-- Chat d'équipe plus vivant (13/12/2026, demande de Loïc) : « voir les bulles quand quelqu'un écrit », « liker et
-- mettre des emojis au message ».
--
-- Comme `equipe_messages` : les deux tables ne sont lues et écrites que par le serveur (clé de service), qui vérifie
-- l'accès au fil. Aucune règle d'accès directe.

-- Réactions : une personne met au plus une fois chaque emoji sur un message. La liste des emojis proposés est tenue
-- par le site (src/lib/equipe-fil/activite.ts) ; la base borne seulement la longueur.
create table public.equipe_reactions (
  message_id uuid not null references public.equipe_messages (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  emoji text not null check (char_length(emoji) between 1 and 16),
  created_at timestamptz not null default now(),
  primary key (message_id, profile_id, emoji)
);

alter table public.equipe_reactions enable row level security;
revoke all on public.equipe_reactions from anon, authenticated;
grant all on public.equipe_reactions to service_role;

-- « En train d'écrire » : une ligne par personne, le fil où elle écrit et le moment de sa dernière frappe signalée.
-- Le site ne la montre que quelques secondes ; la ligne est remplacée à chaque signal et retirée à l'envoi.
-- `fil` : « equipe:<id de l'équipe> » pour le fil Général, « projet:<id du projet> » pour le fil d'un projet.
create table public.equipe_saisie (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  fil text not null check (char_length(fil) between 1 and 60),
  ecrit_at timestamptz not null default now()
);
create index equipe_saisie_fil_idx on public.equipe_saisie (fil, ecrit_at desc);

alter table public.equipe_saisie enable row level security;
revoke all on public.equipe_saisie from anon, authenticated;
grant all on public.equipe_saisie to service_role;

notify pgrst, 'reload schema';
