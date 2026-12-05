-- Profils recherchés dans une annonce (05/12/2026).
--
-- Une même annonce peut chercher plusieurs profils (« Couple », « Agent de sécurité »…) : la personne coche ceux pour
-- lesquels elle postule, et Candidatures affiche un onglet par profil. Un profil « à deux » (couple) fait saisir aussi
-- le ou la partenaire : une seule candidature, deux fiches distinctes (la fiche du ou de la partenaire est créée, ou
-- reprise si son email est déjà connu, et reçoit le lien « Crée ton compte »).

create table public.annonce_profils (
  id uuid primary key default gen_random_uuid(),
  annonce_id uuid not null references public.annonces (id) on delete cascade,
  nom text not null check (length(btrim(nom)) between 1 and 60),
  a_deux boolean not null default false,
  ordre integer not null default 0,
  created_at timestamptz not null default now(),
  unique (annonce_id, nom)
);
create index annonce_profils_annonce_idx on public.annonce_profils (annonce_id, ordre);

create table public.candidature_profils (
  candidature_id uuid not null references public.candidatures (id) on delete cascade,
  profil_id uuid not null references public.annonce_profils (id) on delete cascade,
  primary key (candidature_id, profil_id)
);
create index candidature_profils_profil_idx on public.candidature_profils (profil_id);

-- Partenaire (profil à deux) : sa propre fiche, rattachée à la candidature de la personne qui a postulé. Table à part
-- (pas une 2e colonne candidatures → figurants : elle rendrait ambigus tous les « candidatures … figurants(...) »).
-- Clé primaire sur candidature_id seule : un·e partenaire par candidature, et PostgREST n'y voit pas de table de
-- jonction candidatures ↔ figurants.
create table public.candidature_partenaires (
  candidature_id uuid primary key references public.candidatures (id) on delete cascade,
  figurant_id uuid not null references public.figurants (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index candidature_partenaires_figurant_idx on public.candidature_partenaires (figurant_id);

alter table public.annonce_profils enable row level security;
alter table public.candidature_profils enable row level security;
alter table public.candidature_partenaires enable row level security;

create policy "scoped by projet" on public.annonce_profils for all to authenticated
  using (exists (
    select 1 from public.annonces
    where annonces.id = annonce_profils.annonce_id and public.has_projet_access(annonces.projet_id)
  ))
  with check (exists (
    select 1 from public.annonces
    where annonces.id = annonce_profils.annonce_id and public.has_projet_access(annonces.projet_id)
  ));

create policy "scoped by projet" on public.candidature_profils for all to authenticated
  using (exists (
    select 1 from public.candidatures
    join public.annonces on annonces.id = candidatures.annonce_id
    where candidatures.id = candidature_profils.candidature_id and public.has_projet_access(annonces.projet_id)
  ))
  with check (exists (
    select 1 from public.candidatures
    join public.annonces on annonces.id = candidatures.annonce_id
    where candidatures.id = candidature_profils.candidature_id and public.has_projet_access(annonces.projet_id)
  ));

create policy "scoped by projet" on public.candidature_partenaires for all to authenticated
  using (exists (
    select 1 from public.candidatures
    join public.annonces on annonces.id = candidatures.annonce_id
    where candidatures.id = candidature_partenaires.candidature_id and public.has_projet_access(annonces.projet_id)
  ))
  with check (exists (
    select 1 from public.candidatures
    join public.annonces on annonces.id = candidatures.annonce_id
    where candidatures.id = candidature_partenaires.candidature_id and public.has_projet_access(annonces.projet_id)
  ));

grant all on public.annonce_profils, public.candidature_profils, public.candidature_partenaires to service_role, authenticated;

-- Le ou la partenaire est visible par l'équipe du projet de l'annonce, comme la personne qui a postulé (même règle
-- que 20261102100000, avec la ligne candidature_partenaires en plus).
drop policy if exists "figurants read scope" on public.figurants;
create policy "figurants read scope" on public.figurants for select to authenticated
using (
  exists (select 1 from public.profiles p where p.id = auth.uid())
  and (
    public.is_owner()
    or (est_comedien and comedien_pool_id = coalesce(
        (select p.comedien_pool_id from public.profiles p where p.id = auth.uid()), auth.uid()))
    or (not est_comedien and (
        (acces_compte and public.voit_base_profils())
        or (temporaire_projet_id is not null and public.has_projet_access(temporaire_projet_id))
        or exists (select 1 from public.bookings b where b.figurant_id = figurants.id and public.has_projet_access(b.projet_id))
        or exists (select 1 from public.casting_entries c where c.figurant_id = figurants.id and public.has_projet_access(c.projet_id))
        or exists (select 1 from public.essayages e where e.figurant_id = figurants.id and public.has_projet_access(e.projet_id))
        or exists (select 1 from public.candidatures ca join public.annonces a on a.id = ca.annonce_id
                   where ca.figurant_id = figurants.id and public.has_projet_access(a.projet_id))
        or exists (select 1 from public.candidature_partenaires cp
                   join public.candidatures ca on ca.id = cp.candidature_id
                   join public.annonces a on a.id = ca.annonce_id
                   where cp.figurant_id = figurants.id and public.has_projet_access(a.projet_id))
      )
    )
  )
);
