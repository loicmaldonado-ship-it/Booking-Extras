do $test$
declare person uuid:=gen_random_uuid(); project uuid:=gen_random_uuid(); role_id uuid:=gen_random_uuid(); entry_id uuid:=gen_random_uuid(); photo text; video text; future_day date:=current_date+1;
begin begin
 insert into public.projets(id,nom,owner_id) values(project,'Storage casting fictif','00000000-0000-4000-8000-00000000c0c0');
 insert into public.figurants(id,prenom,nom,date_naissance) values(person,'Casting','Storage fictif','1990-01-01');
 insert into public.casting_roles(id,projet_id,nom,nb_videos,photo_labels,date_limite_envoi) values(role_id,project,'Rôle fictif',1,array['Portrait'],future_day);
 insert into public.casting_entries(id,projet_id,figurant_id,role_id) values(entry_id,project,person,role_id);
 photo:=person::text||'/casting-'||entry_id::text||'-Portrait-'||gen_random_uuid()::text||'.jpg';
 video:=person::text||'/'||entry_id::text||'-video-0-'||gen_random_uuid()::text||'.mp4';
 insert into storage.objects(bucket_id,name) values('figurant-photos',photo),('casting-videos',video);
 update public.casting_entries set submitted_at=now() where id=entry_id;
 begin insert into storage.objects(bucket_id,name) values('figurant-photos',person::text||'/casting-'||entry_id::text||'-Portrait-'||gen_random_uuid()::text||'.jpg'); raise exception using errcode='ZX002',message='Photo tardive acceptée'; exception when insufficient_privilege then null; end;
 begin insert into storage.objects(bucket_id,name) values('casting-videos',person::text||'/'||entry_id::text||'-video-1-'||gen_random_uuid()::text||'.mp4'); raise exception using errcode='ZX002',message='Vidéo tardive acceptée'; exception when insufficient_privilege then null; end;
 begin update storage.objects set metadata='{}' where bucket_id='figurant-photos' and name=photo; raise exception using errcode='ZX002',message='Remplacement public tardif accepté'; exception when insufficient_privilege then null; end;
 insert into storage.objects(bucket_id,name) values('figurant-photos',person::text||'/casting-Portrait-'||gen_random_uuid()::text||'.jpg'),('casting-videos',person::text||'/'||entry_id::text||'-video-'||gen_random_uuid()::text||'.mp4');
 -- 17/12/2026 : une fois l'envoi transmis, seule la vidéo que le serveur est en train d'alléger peut être remplacée.
 begin update storage.objects set metadata='{}' where bucket_id='casting-videos' and name=video; raise exception using errcode='ZX002',message='Remplacement vidéo tardif accepté'; exception when insufficient_privilege then null; end;
 insert into public.casting_videos_allegees(path,statut,essais) values(video,'en_cours',1);
 update storage.objects set metadata='{}' where bucket_id='casting-videos' and name=video;
 insert into storage.objects(bucket_id,name) values('casting-videos',video) on conflict(bucket_id,name) do update set metadata='{}';
 begin insert into storage.objects(bucket_id,name) values('casting-videos',person::text||'/'||entry_id::text||'-video-1-'||gen_random_uuid()::text||'.mp4'); raise exception using errcode='ZX002',message='Autre vidéo acceptée pendant un allègement'; exception when insufficient_privilege then null; end;
 begin update storage.objects set metadata='{}' where bucket_id='figurant-photos' and name=photo; raise exception using errcode='ZX002',message='Photo remplacée pendant un allègement'; exception when insufficient_privilege then null; end;
 update public.casting_videos_allegees set updated_at=now()-interval '11 minutes' where path=video;
 begin update storage.objects set metadata='{}' where bucket_id='casting-videos' and name=video; raise exception using errcode='ZX002',message='Réservation périmée acceptée'; exception when insufficient_privilege then null; end;
 update public.casting_videos_allegees set statut='ok',updated_at=now() where path=video;
 begin update storage.objects set metadata='{}' where bucket_id='casting-videos' and name=video; raise exception using errcode='ZX002',message='Remplacement accepté après la fin de l''allègement'; exception when insufficient_privilege then null; end;
 -- 13/12/2026 : le statut ne ferme plus le dépôt (seuls un envoi déjà transmis et la date limite le ferment).
 update public.casting_entries set submitted_at=null,statut='confirmé' where id=entry_id;
 insert into storage.objects(bucket_id,name) values('figurant-photos',person::text||'/casting-'||entry_id::text||'-Portrait-'||gen_random_uuid()::text||'.jpg'),('casting-videos',person::text||'/'||entry_id::text||'-video-0-'||gen_random_uuid()::text||'.mp4');
 update public.casting_entries set statut='proposé' where id=entry_id;
 update public.casting_roles set date_limite_envoi=current_date-1 where id=role_id;
 begin insert into storage.objects(bucket_id,name) values('casting-videos',person::text||'/'||entry_id::text||'-video-0-'||gen_random_uuid()::text||'.mp4'); raise exception using errcode='ZX002',message='Deadline ignorée'; exception when insufficient_privilege then null; end;
 assert not has_function_privilege('authenticated','public.enforce_public_casting_storage_state()','EXECUTE'),'Fonction interne publique';
 raise exception using errcode='ZX001',message='rollback fixtures';
 exception when sqlstate 'ZX001' then null; end;
end $test$;
