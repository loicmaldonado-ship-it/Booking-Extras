-- Rappels de l'équipe (11/12/2026, demande de Loïc) : « un système de rappel comme Rappels d'Apple. On ajoute des
-- requêtes selon les pages et assigné à quelqu'un ». Troisième onglet de la fenêtre d'équipe.
--
-- Une demande appartient à UN fil, comme un message du chat : celui de l'équipe ou celui d'un projet. Elle garde la
-- page d'où elle a été écrite (pour y revenir d'un clic), la personne à qui elle est confiée (vide = toute l'équipe),
-- une échéance facultative, et qui l'a cochée. Table lue et écrite par le serveur seulement, qui vérifie l'accès au
-- fil : aucune règle d'accès directe, comme `equipe_messages`.

create table public.equipe_rappels (
  id uuid primary key default gen_random_uuid(),
  equipe_id uuid,
  projet_id uuid references public.projets (id) on delete cascade,
  texte text not null check (char_length(btrim(texte)) between 1 and 500),
  cree_par uuid references public.profiles (id) on delete set null,
  assigne_a uuid references public.profiles (id) on delete set null,
  echeance date,
  -- Adresse interne seulement (« /casting?role=… ») : jamais un lien vers un autre site.
  page_lien text check (page_lien is null or (char_length(page_lien) <= 300 and page_lien like '/%' and page_lien not like '//%')),
  page_nom text check (page_nom is null or char_length(page_nom) <= 120),
  fait_at timestamptz,
  fait_par uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint equipe_rappels_un_seul_fil check ((equipe_id is null) <> (projet_id is null))
);
create index equipe_rappels_projet_idx on public.equipe_rappels (projet_id, created_at desc) where projet_id is not null;
create index equipe_rappels_equipe_idx on public.equipe_rappels (equipe_id, created_at desc) where equipe_id is not null;
create index equipe_rappels_assigne_idx on public.equipe_rappels (assigne_a) where fait_at is null;

alter table public.equipe_rappels enable row level security;
revoke all on public.equipe_rappels from anon, authenticated;
grant all on public.equipe_rappels to service_role;
