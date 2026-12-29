-- Corbeille de 30 jours (29/12/2026). Un rôle, une journée, des personnes retirées d'une journée ou une fiche
-- supprimé·es ne disparaissent plus tout de suite : une copie complète (la ligne et tout ce qui part avec elle) est
-- gardée 30 jours, et se restaure d'un clic. Rien ne change dans les autres tables : la suppression reste une vraie
-- suppression, la corbeille est une copie à part — aucune liste du site n'a donc à « ignorer les supprimés ».
create table if not exists public.corbeille (
  id uuid primary key default gen_random_uuid(),
  genre text not null check (genre in ('role', 'journee', 'bookings', 'fiche')),
  -- Projet concerné (droits d'accès) ; vide pour une fiche de la Base Profils.
  projet_id uuid references public.projets(id) on delete cascade,
  titre text not null check (char_length(titre) between 1 and 200),
  detail text,
  -- { "groupes": [{ "t": table, "l": [lignes] }, …], "liens": [{ "t", "id", "c", "v" }, …] } — voir corbeille_capturer.
  contenu jsonb not null,
  -- Fichiers à effacer quand la copie est purgée : [{ "bucket": …, "chemins": […] }].
  fichiers jsonb not null default '[]'::jsonb,
  supprime_par uuid references public.profiles(id) on delete set null,
  supprime_le timestamptz not null default now()
);
create index if not exists corbeille_projet_idx on public.corbeille (projet_id, supprime_le desc);
create index if not exists corbeille_supprime_le_idx on public.corbeille (supprime_le);

-- Aucune politique : la corbeille n'est lue et écrite que par le serveur, qui vérifie le compte et le projet.
alter table public.corbeille enable row level security;
grant all on public.corbeille to service_role;

-- Copie les lignes p_ids de p_table et tout ce que leur suppression emporterait : les lignes des tables liées
-- « on delete cascade » (de proche en proche), et la trace des liens « on delete set null » (pour les renouer à la
-- restauration). Les tables sont lues dans le catalogue de la base : une table ajoutée plus tard est prise d'office.
create or replace function public.corbeille_capturer(p_table text, p_ids uuid[])
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_groupes jsonb := '[]'::jsonb;
  v_liens jsonb := '[]'::jsonb;
  v_vus text[] := '{}';
  v_i int := 0;
  v_table text;
  v_lignes jsonb;
  v_nouvelles jsonb;
  v_trouvees jsonb;
  v_valeurs text[];
  v_fk record;
begin
  if to_regclass(format('public.%I', p_table)) is null then
    raise exception 'corbeille : table inconnue';
  end if;
  execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x where x.id = any($1)', p_table)
    into v_lignes using p_ids;
  if jsonb_array_length(v_lignes) = 0 then
    return jsonb_build_object('groupes', '[]'::jsonb, 'liens', '[]'::jsonb);
  end if;
  v_groupes := jsonb_build_array(jsonb_build_object('t', p_table, 'l', v_lignes));
  select array_agg(p_table || ':' || coalesce(l ->> 'id', md5(l::text))) into v_vus from jsonb_array_elements(v_lignes) l;

  while v_i < jsonb_array_length(v_groupes) loop
    if v_i > 300 then
      raise exception 'corbeille : trop de tables liées';
    end if;
    v_table := v_groupes -> v_i ->> 't';
    v_lignes := v_groupes -> v_i -> 'l';
    v_i := v_i + 1;
    for v_fk in
      select enfant.relname as enfant, ce.attname as colonne, cp.attname as cible, c.confdeltype as effet,
        exists (select 1 from pg_attribute i where i.attrelid = c.conrelid and i.attname = 'id' and not i.attisdropped) as a_un_id
      from pg_constraint c
      join pg_class enfant on enfant.oid = c.conrelid
      join pg_attribute ce on ce.attrelid = c.conrelid and ce.attnum = c.conkey[1]
      join pg_attribute cp on cp.attrelid = c.confrelid and cp.attnum = c.confkey[1]
      where c.contype = 'f'
        and c.connamespace = 'public'::regnamespace
        and c.confrelid = to_regclass(format('public.%I', v_table))
        and array_length(c.conkey, 1) = 1
        and c.confdeltype in ('c', 'n')
      order by enfant.relname, ce.attname
    loop
      select array_agg(distinct l ->> v_fk.cible) into v_valeurs
      from jsonb_array_elements(v_lignes) l where l ->> v_fk.cible is not null;
      continue when v_valeurs is null;

      if v_fk.effet = 'c' then
        execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x where x.%I::text = any($1)', v_fk.enfant, v_fk.colonne)
          into v_trouvees using v_valeurs;
        -- Une ligne atteinte par deux chemins n'est copiée qu'une fois.
        select coalesce(jsonb_agg(l), '[]'::jsonb) into v_nouvelles
        from jsonb_array_elements(v_trouvees) l
        where not (v_fk.enfant || ':' || coalesce(l ->> 'id', md5(l::text)) = any(v_vus));
        if jsonb_array_length(v_nouvelles) > 0 then
          select v_vus || array_agg(v_fk.enfant || ':' || coalesce(l ->> 'id', md5(l::text))) into v_vus from jsonb_array_elements(v_nouvelles) l;
          v_groupes := v_groupes || jsonb_build_array(jsonb_build_object('t', v_fk.enfant, 'l', v_nouvelles));
        end if;
      elsif v_fk.a_un_id then
        execute format(
          'select coalesce(jsonb_agg(jsonb_build_object(''t'', %L, ''id'', x.id, ''c'', %L, ''v'', x.%I)), ''[]''::jsonb) from public.%I x where x.%I::text = any($1)',
          v_fk.enfant, v_fk.colonne, v_fk.colonne, v_fk.enfant, v_fk.colonne
        ) into v_trouvees using v_valeurs;
        v_liens := v_liens || v_trouvees;
      end if;
    end loop;
  end loop;
  return jsonb_build_object('groupes', v_groupes, 'liens', v_liens);
end;
$$;

-- Remet en place une copie de la corbeille, en une seule transaction : les lignes dans l'ordre où elles ont été
-- copiées (parents d'abord), puis les liens renoués. Une ligne qui ne peut plus revenir (le profil a été supprimé
-- entre-temps, la personne est déjà revenue dans la journée…) est laissée de côté et comptée ; si aucune des lignes
-- principales ne revient, rien n'est restauré et la copie reste dans la corbeille.
create or replace function public.corbeille_restaurer(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_contenu jsonb;
  v_groupe jsonb;
  v_ligne jsonb;
  v_lien jsonb;
  v_table text;
  v_colonnes text;
  v_restantes jsonb;
  v_encore jsonb;
  v_passe int := 0;
  v_progres boolean := true;
  v_racines int := 0;
  v_lignes int := 0;
  v_laissees int := 0;
  v_liens int := 0;
  v_n int;
  v_cause text := null;
  v_premier boolean;
begin
  select contenu into v_contenu from public.corbeille where id = p_id for update;
  if v_contenu is null then
    return jsonb_build_object('erreur', 'introuvable');
  end if;

  -- File des lignes à remettre, dans l'ordre de la copie ; « r » marque les lignes principales (premier groupe).
  select coalesce(jsonb_agg(jsonb_build_object('t', g.groupe ->> 't', 'l', l.ligne, 'r', g.rang = 1) order by g.rang, l.rang), '[]'::jsonb)
  into v_restantes
  from jsonb_array_elements(v_contenu -> 'groupes') with ordinality as g(groupe, rang),
       jsonb_array_elements(g.groupe -> 'l') with ordinality as l(ligne, rang);

  -- Plusieurs passes : une ligne refusée parce que sa ligne parente n'est pas encore revenue est retentée.
  while v_progres and v_passe < 4 and jsonb_array_length(v_restantes) > 0 loop
    v_passe := v_passe + 1;
    v_progres := false;
    v_encore := '[]'::jsonb;
    for v_groupe in select * from jsonb_array_elements(v_restantes) loop
      v_table := v_groupe ->> 't';
      v_ligne := v_groupe -> 'l';
      if to_regclass(format('public.%I', v_table)) is null then
        v_laissees := v_laissees + 1;
        v_cause := coalesce(v_cause, 'table disparue : ' || v_table);
        continue;
      end if;
      -- Colonnes encore présentes dans la table et que l'on peut écrire (ni calculées, ni numérotées d'office).
      select string_agg(format('%I', a.attname), ', ' order by a.attnum) into v_colonnes
      from pg_attribute a
      where a.attrelid = to_regclass(format('public.%I', v_table))
        and a.attnum > 0 and not a.attisdropped and a.attgenerated = '' and a.attidentity <> 'a'
        and v_ligne ? a.attname;
      begin
        execute format('insert into public.%I (%s) select %s from jsonb_populate_record(null::public.%I, $1)', v_table, v_colonnes, v_colonnes, v_table)
          using v_ligne;
        v_lignes := v_lignes + 1;
        v_progres := true;
        if (v_groupe ->> 'r')::boolean then v_racines := v_racines + 1; end if;
      exception
        when foreign_key_violation then
          v_encore := v_encore || jsonb_build_array(v_groupe);
          if (v_groupe ->> 'r')::boolean then v_cause := coalesce(v_cause, 'lien'); end if;
        when unique_violation then
          v_laissees := v_laissees + 1;
          if (v_groupe ->> 'r')::boolean then v_cause := coalesce(v_cause, 'doublon'); end if;
      end;
    end loop;
    v_restantes := v_encore;
  end loop;
  v_laissees := v_laissees + jsonb_array_length(v_restantes);

  if v_racines = 0 then
    -- Rien de principal n'a pu revenir : tout est annulé (y compris les lignes secondaires déjà remises).
    raise exception 'corbeille_rien:%', coalesce(v_cause, 'inconnu');
  end if;

  for v_lien in select * from jsonb_array_elements(coalesce(v_contenu -> 'liens', '[]'::jsonb)) loop
    continue when to_regclass(format('public.%I', v_lien ->> 't')) is null;
    begin
      execute format('update public.%I set %I = $1 where id = $2 and %I is null', v_lien ->> 't', v_lien ->> 'c', v_lien ->> 'c')
        using (v_lien ->> 'v')::uuid, (v_lien ->> 'id')::uuid;
      get diagnostics v_n = row_count;
      v_liens := v_liens + v_n;
    exception
      when foreign_key_violation or unique_violation or undefined_column or invalid_text_representation then null;
    end;
  end loop;

  delete from public.corbeille where id = p_id;
  return jsonb_build_object('racines', v_racines, 'lignes', v_lignes, 'laissees', v_laissees, 'liens', v_liens);
end;
$$;

revoke all on function public.corbeille_capturer(text, uuid[]) from public, anon, authenticated;
revoke all on function public.corbeille_restaurer(uuid) from public, anon, authenticated;
grant execute on function public.corbeille_capturer(text, uuid[]) to service_role;
grant execute on function public.corbeille_restaurer(uuid) to service_role;
