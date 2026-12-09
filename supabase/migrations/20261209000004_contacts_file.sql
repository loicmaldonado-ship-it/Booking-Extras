-- Contacts du Mac (09/12/2026, demande de Loïc) : « 📇 Ajouter à mes contacts » met des fiches en file ; le relais
-- Mac de la personne (le même que pour les textos, identifié par sa clé) les range dans l'app Contacts : création ou
-- mise à jour (reconnue par le numéro, puis l'email), dans un groupe par projet, synchronisé sur l'iPhone par iCloud.
-- Remplace l'import d'un fichier .vcf à la main (doublons à chaque import, rien jusqu'à l'iPhone sans manipulation).

create table if not exists public.contacts_file (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  prenom text not null default '',
  nom text not null default '',
  telephone text,
  email text,
  groupe text not null,
  note text,
  statut text not null default 'en_attente' check (statut in ('en_attente', 'pris', 'fait', 'erreur')),
  -- « cree » / « mis_a_jour » quand c'est fait, sinon le message d'erreur du relais.
  resultat text,
  created_at timestamptz not null default now(),
  pris_le timestamptz,
  traite_le timestamptz,
  constraint contacts_file_joignable check (telephone is not null or email is not null or statut in ('fait', 'erreur'))
);
create index if not exists contacts_file_profile_statut_idx on public.contacts_file (profile_id, statut, created_at);

-- Données personnelles : seul le serveur y touche (aucune règle d'accès pour les comptes).
alter table public.contacts_file enable row level security;
revoke all on public.contacts_file from public, anon, authenticated;
grant all on public.contacts_file to service_role;

-- Le relais a interrogé la file des contacts (relais à jour) : sans cette date, le site demande de le réinstaller.
alter table public.relais_textos add column if not exists contacts_le timestamptz;
