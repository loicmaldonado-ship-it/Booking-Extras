-- Homonyme entre une fiche de rôle sans compte et un profil de la base (10/12/2026, demande de Loïc).
--
-- Un agent propose quelqu'un par son prénom et son nom, sans email : si la personne n'existe que dans la base
-- commune (profil avec compte), le site ne fait pas le lien et crée une seconde fiche, vide, dans la base privée de
-- l'équipe. On ne fusionne jamais tout seul sur un nom (homonymes) : la carte du Casting le signale, et une cheffe
-- confirme « c'est la même personne » ou « ce n'est pas elle ».

-- Homonymes déjà écartés pour cette fiche (« ce n'est pas elle ») : ils ne sont plus signalés.
alter table public.figurants add column if not exists homonymes_ecartes uuid[] not null default '{}';

-- Même nom = mêmes lettres, sans tenir compte des accents, des majuscules, des tirets ni des espaces en trop.
create or replace function public.nom_normalise(t text)
returns text language sql immutable parallel safe set search_path = '' as $fn$
  select btrim(regexp_replace(lower(translate(coalesce(t, ''),
    'àâäáãåçéèêëíìîïñóòôöõúùûüýÿÀÂÄÁÃÅÇÉÈÊËÍÌÎÏÑÓÒÔÖÕÚÙÛÜÝŸ',
    'aaaaaaceeeeiiiinooooouuuuyyaaaaaaceeeeiiiinooooouuuuyy')), '[[:space:]-]+', ' ', 'g'));
$fn$;
revoke all on function public.nom_normalise(text) from public, anon;
grant execute on function public.nom_normalise(text) to authenticated, service_role;

create index if not exists figurants_nom_normalise_idx on public.figurants (public.nom_normalise(nom));

-- Profils de la base commune qui portent le même prénom et le même nom que ces fiches de rôle sans compte.
-- Lue avec les droits de la personne connectée : elle ne voit que les fiches que les règles d'accès lui montrent.
create or replace function public.homonymes_base(p_ids uuid[])
returns table (fiche_id uuid, profil_id uuid, prenom text, nom text, date_naissance date, ville text)
language sql stable security invoker set search_path = '' as $fn$
  select m.id, k.id, k.prenom, k.nom, k.date_naissance, k.ville
  from public.figurants m
  join public.figurants k
    on public.nom_normalise(k.nom) = public.nom_normalise(m.nom)
   and public.nom_normalise(k.prenom) = public.nom_normalise(m.prenom)
  where m.id = any (p_ids)
    and m.est_comedien and not m.acces_compte and m.cree_via_casting and not m.sensible
    and k.acces_compte and not k.est_comedien
    and public.nom_normalise(m.nom) <> ''
    and not (k.id = any (m.homonymes_ecartes))
  order by m.id, k.nom, k.prenom;
$fn$;
revoke all on function public.homonymes_base(uuid[]) from public, anon;
grant execute on function public.homonymes_base(uuid[]) to authenticated;

-- « C'est la même personne » : tout ce qui tient à la fiche de rôle (rôles, photos et vidéos de casting, liens,
-- messages) passe sur le profil avec compte, puis la fiche de rôle disparaît. D'un seul tenant : au moindre
-- conflit, rien n'est changé. Réservée aux chef·fes, sur une fiche de rôle sans compte de leur équipe.
create or replace function public.fusionner_fiche_role(p_fiche uuid, p_profil uuid)
returns void language plpgsql security definer set search_path = '' as $fn$
declare
  m public.figurants%rowtype;
  k public.figurants%rowtype;
  relation record;
  sans_agent boolean;
begin
  if auth.uid() is null or not public.staff_session_is_current() then
    raise exception 'Session expirée.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles p where p.id = auth.uid() and (p.is_owner or p.role = 'chef')) then
    raise exception 'Fusion réservée aux chef·fes de casting.' using errcode = '42501', hint = 'reserve_chef';
  end if;
  if p_fiche is null or p_profil is null or p_fiche = p_profil then
    raise exception 'Deux fiches distinctes sont obligatoires.' using errcode = '22023';
  end if;

  -- Ordre de verrouillage stable (évite un blocage croisé si deux demandes arrivent en sens inverse).
  perform id from public.figurants where id in (p_fiche, p_profil) order by id for update;
  select * into m from public.figurants where id = p_fiche;
  select * into k from public.figurants where id = p_profil;
  if m.id is null or k.id is null then
    raise exception 'Fiche introuvable.' using errcode = 'P0002';
  end if;

  if not (m.est_comedien and not m.acces_compte and m.cree_via_casting) then
    raise exception 'Cette fiche n''est pas une fiche de rôle sans compte.' using errcode = '23514', hint = 'pas_fiche_role';
  end if;
  if not (public.is_owner() or m.comedien_pool_id = public.equipe_session()) then
    raise exception 'Cette fiche appartient à une autre équipe.' using errcode = '42501';
  end if;
  if not (k.acces_compte and not k.est_comedien) then
    raise exception 'Le profil à garder doit avoir un compte.' using errcode = '23514', hint = 'pas_profil_compte';
  end if;
  if public.nom_normalise(m.nom) <> public.nom_normalise(k.nom)
     or public.nom_normalise(m.prenom) <> public.nom_normalise(k.prenom) then
    raise exception 'Les deux fiches ne portent pas le même nom.' using errcode = '23514', hint = 'noms_differents';
  end if;
  if m.sensible then
    raise exception 'Fiche au contact réservé : rends d''abord son contact visible.' using errcode = '23514', hint = 'sensible';
  end if;
  if m.anonymise or m.anonymisation_en_cours_at is not null or k.anonymise or k.anonymisation_en_cours_at is not null then
    raise exception 'Fusion impossible pendant ou après un effacement.' using errcode = '23514';
  end if;
  if exists (select 1 from public.figurant_comptes c where c.figurant_id = m.id)
     or exists (select 1 from public.minor_dossiers d where d.figurant_id in (m.id, k.id))
     or exists (select 1 from public.minor_guardians g where g.figurant_id in (m.id, k.id)) then
    raise exception 'Fusion à faire par le compte propriétaire (compte ou dossier de mineur·e en jeu).' using errcode = '23514', hint = 'proprietaire';
  end if;
  -- Une photo hors casting sur la fiche de rôle irait dans la galerie personnelle du profil, visible de toutes les
  -- équipes et de la personne : ce cas reste au compte propriétaire.
  if exists (select 1 from public.figurant_photos ph where ph.figurant_id = m.id and ph.projet_id is null) then
    raise exception 'Cette fiche a des photos hors casting : fusion à faire par le compte propriétaire.' using errcode = '23514', hint = 'proprietaire';
  end if;

  -- Liens : un seul par libellé sur une fiche. Si le profil a déjà sa bande démo, la sienne reste ; celle de la
  -- fiche proposée est gardée dans les notes du rôle (privées à l'équipe) quand l'adresse est différente.
  update public.casting_entries e
  set notes = concat_ws(E'\n\n', nullif(btrim(coalesce(e.notes, '')), ''), ajout.texte)
  from (
    select string_agg(l.label || ' (fiche proposée) : ' || l.url, E'\n' order by l.label) as texte
    from public.figurant_liens l
    where l.figurant_id = m.id
      and exists (select 1 from public.figurant_liens kl where kl.figurant_id = k.id and kl.label = l.label)
      and not exists (select 1 from public.figurant_liens kl where kl.figurant_id = k.id and kl.url = l.url)
  ) ajout
  where e.figurant_id = m.id and ajout.texte is not null;
  delete from public.figurant_liens l
  where l.figurant_id = m.id
    and exists (select 1 from public.figurant_liens kl
                where kl.figurant_id = k.id and (kl.label = l.label or kl.url = l.url));

  -- Tout ce qui pointe vers la fiche de rôle passe sur le profil ; une contrainte d'unicité (déjà dans le même
  -- rôle, par exemple) annule l'ensemble.
  for relation in
    select n.nspname as schema_name, r.relname as table_name, a.attname as column_name
    from pg_catalog.pg_constraint c
    join pg_catalog.pg_class r on r.oid = c.conrelid
    join pg_catalog.pg_namespace n on n.oid = r.relnamespace
    join pg_catalog.pg_attribute a on a.attrelid = r.oid and a.attnum = c.conkey[1]
    where c.contype = 'f'
      and c.confrelid = 'public.figurants'::regclass
      and n.nspname = 'public'
      and array_length(c.conkey, 1) = 1
      and array_length(c.confkey, 1) = 1
    order by n.nspname, r.relname, a.attname
  loop
    execute format('update %I.%I set %I = $1 where %I = $2',
      relation.schema_name, relation.table_name, relation.column_name, relation.column_name)
      using k.id, m.id;
  end loop;

  -- L'agent de la fiche de rôle n'est repris que si le profil n'en a aucun ; l'équipe est notée comme ayant casté
  -- la personne (son onglet Comédien·nes, l'agent affiché sur la fiche). Le profil reste dans la base commune.
  sans_agent := coalesce(k.agent_nom, k.agent_email, k.agent_telephone, k.agent_agence) is null;
  update public.figurants f
  set agent_nom = case when sans_agent then m.agent_nom else f.agent_nom end,
      agent_email = case when sans_agent then m.agent_email else f.agent_email end,
      agent_telephone = case when sans_agent then m.agent_telephone else f.agent_telephone end,
      agent_agence = case when sans_agent then m.agent_agence else f.agent_agence end,
      taille_cm = coalesce(f.taille_cm, m.taille_cm),
      equipes_comedien = case
        when m.comedien_pool_id is null then f.equipes_comedien
        else (select array_agg(distinct x) from unnest(coalesce(f.equipes_comedien, '{}'::uuid[]) || m.comedien_pool_id) x)
      end
  where f.id = k.id;

  delete from public.figurants where id = m.id;
end;
$fn$;
revoke all on function public.fusionner_fiche_role(uuid, uuid) from public, anon;
grant execute on function public.fusionner_fiche_role(uuid, uuid) to authenticated;
