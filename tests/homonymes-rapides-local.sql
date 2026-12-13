-- Homonymes du Casting (13/12/2026) : mêmes résultats qu'avant, sans relire toute la base pour chaque fiche de rôle.
-- Sur le vrai site, la page Casting mettait 6,6 s pour 330 profils à cause de cette recherche. Ici : 3 000 profils
-- avec compte et 200 fiches de rôle sans compte, lus par une cheffe NON propriétaire (les règles d'accès s'appliquent).
-- L'ancienne version demandait plusieurs secondes sur ce volume ; la nouvelle, quelques dizaines de millisecondes.
do $test$
declare
  cheffe uuid := gen_random_uuid(); autre uuid := gen_random_uuid();
  session_cheffe uuid := gen_random_uuid();
  fiches uuid[]; fiche_accent uuid := gen_random_uuid(); fiche_ecartee uuid := gen_random_uuid();
  fiche_autre_equipe uuid := gen_random_uuid(); fiche_sans_homonyme uuid := gen_random_uuid();
  profil_accent uuid := gen_random_uuid(); profil_ecarte uuid := gen_random_uuid();
  debut timestamptz; duree interval; n int;
begin begin
  perform set_config('request.jwt.claim.role','service_role',true);
  insert into auth.users(id,email,aud,role,raw_user_meta_data,raw_app_meta_data) values
    (cheffe,'homonymes-'||cheffe::text||'@example.test','authenticated','authenticated','{}','{}'),
    (autre,'homonymes-'||autre::text||'@example.test','authenticated','authenticated','{}','{}');
  update public.profiles set role='chef',is_owner=false where id in (cheffe,autre);
  insert into auth.sessions(id,user_id,created_at) values(session_cheffe,cheffe,now());

  -- La base commune : 3 000 profils avec compte.
  insert into public.figurants(id,prenom,nom,acces_compte,est_comedien,cree_via_casting)
  select gen_random_uuid(),'Prénomfictif'||(g%400),'Nomfictif'||(g%900),true,false,false from generate_series(1,3000) g;
  insert into public.figurants(id,prenom,nom,acces_compte,est_comedien,cree_via_casting) values
    (profil_accent,'Hélène','Dupont-Martin Homonyme',true,false,false),
    (profil_ecarte,'Écarté','Homonyme Refusé',true,false,false);

  -- 200 fiches de rôle sans compte dans l'équipe de la cheffe, aucune ne porte le nom d'un profil de la base…
  with creees as (
    insert into public.figurants(id,prenom,nom,acces_compte,est_comedien,cree_via_casting,comedien_pool_id)
    select gen_random_uuid(),'Prénomrole'||g,'Nomrole'||g,false,true,true,cheffe from generate_series(1,200) g returning id)
  select array_agg(id) into fiches from creees;
  -- … sauf celles-ci : même nom aux accents, majuscules et tirets près ; homonyme déjà écarté ; fiche d'une autre équipe.
  insert into public.figurants(id,prenom,nom,acces_compte,est_comedien,cree_via_casting,comedien_pool_id,homonymes_ecartes) values
    (fiche_accent,'HELENE','dupont martin  homonyme',false,true,true,cheffe,'{}'),
    (fiche_ecartee,'ecarte','Homonyme refuse',false,true,true,cheffe,array[profil_ecarte]),
    (fiche_autre_equipe,'Helene','Dupont Martin Homonyme',false,true,true,autre,'{}'),
    (fiche_sans_homonyme,'Seule','Sans Homonyme Du Tout',false,true,true,cheffe,'{}');
  fiches := fiches || array[fiche_accent,fiche_ecartee,fiche_autre_equipe,fiche_sans_homonyme];
  analyze public.figurants;

  perform set_config('request.jwt.claims',jsonb_build_object('sub',cheffe,'role','authenticated','session_id',session_cheffe)::text,true);
  set local role authenticated;
  assert not public.is_owner(),'La cheffe de test ne doit pas être propriétaire';
  assert public.voit_base_profils(),'La cheffe de test doit voir la Base Profils';

  debut := clock_timestamp();
  select count(*) into n from public.homonymes_base(fiches);
  duree := clock_timestamp() - debut;
  assert n = 1, 'Un seul homonyme attendu, trouvé : '||n;
  assert (select count(*) = 1 from public.homonymes_base(fiches) h where h.fiche_id = fiche_accent and h.profil_id = profil_accent and h.prenom = 'Hélène'),
    'Homonyme aux accents, majuscules et tirets près non trouvé';
  assert not exists (select 1 from public.homonymes_base(fiches) h where h.fiche_id = fiche_ecartee), 'Homonyme écarté encore signalé';
  assert not exists (select 1 from public.homonymes_base(fiches) h where h.fiche_id = fiche_autre_equipe), 'Fiche d''une autre équipe signalée';
  assert not exists (select 1 from public.homonymes_base(fiches) h where h.fiche_id = fiche_sans_homonyme), 'Faux homonyme';
  assert (select count(*) = 0 from public.homonymes_base('{}'::uuid[])), 'Liste vide : aucun résultat attendu';
  -- Garde-fou de vitesse, large : l'ancienne version (une lecture de la base par fiche) dépassait plusieurs secondes.
  assert duree < interval '2 seconds', 'Recherche d''homonymes trop lente : '||duree;
  reset role;

  raise exception using errcode='ZX001',message='rollback fixtures';
  exception when sqlstate 'ZX001' then null; end;
end $test$;
