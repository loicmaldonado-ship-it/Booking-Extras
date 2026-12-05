-- Carte des profils et ciblage par lieu.
-- Position (lat/lng) de l'adresse de chaque profil, calculée par la Base Adresse Nationale (service public) :
-- geo_cle = adresse normalisée utilisée pour le calcul (pour ne recalculer que si l'adresse change) ;
-- lat/lng nuls avec une geo_cle = adresse essayée mais introuvable.
alter table public.figurants
  add column if not exists lat double precision,
  add column if not exists lng double precision,
  add column if not exists geo_cle text;

-- Ciblage par lieu d'une annonce figurant·es / silhouettes (option) : lieu du décor (adresse ou code postal) et rayon ;
-- les candidatures plus loin reçoivent une alerte.
alter table public.annonces
  add column if not exists ciblage_lieu boolean not null default false,
  add column if not exists lieu_decor text,
  add column if not exists lieu_decor_lat double precision,
  add column if not exists lieu_decor_lng double precision,
  add column if not exists lieu_decor_rayon_km integer not null default 100;

-- Effacement RGPD : la position fait partie des données personnelles à vider.
create or replace function public.preparer_effacement_figurant(p_id uuid,p_actor uuid)
returns jsonb language plpgsql security invoker set search_path='' as $fn$
begin
 if current_setting('role',true)<>'service_role' or not exists(select 1 from public.profiles where id=p_actor and is_owner and role='chef') then raise exception 'Effacement réservé au propriétaire' using errcode='42501'; end if;
 perform 1 from public.figurants where id=p_id for update;
 if not found then raise exception 'Profil introuvable' using errcode='P0002'; end if;
 perform pg_catalog.set_config('booking.rgpd_cleanup','1',true);
 insert into public.rgpd_fichiers_a_effacer(figurant_id,bucket,path,prepared_by)
 select p_id,m.bucket,m.path,p_actor from public.rgpd_media_paths(p_id) m where m.path is not null and length(m.path)>0
 on conflict(figurant_id,bucket,path) do nothing;
 if exists(select 1 from public.rgpd_fichiers_a_effacer q join public.figurant_photos f on q.bucket='figurant-photos' and f.storage_path=q.path where q.figurant_id=p_id and f.figurant_id<>p_id)
 or exists(select 1 from public.rgpd_fichiers_a_effacer q join public.casting_entries e on q.bucket='casting-videos' and q.path=any(e.video_storage_paths) where q.figurant_id=p_id and e.figurant_id<>p_id) then
  raise exception 'Un média est partagé avec un autre profil : vérifier le doublon avant effacement' using errcode='23503';
 end if;
 update public.figurants set anonymisation_en_cours_at=coalesce(anonymisation_en_cours_at,now()),acces_compte=false,
  civilite=null,prenom='Profil',nom='effacement en cours',email=null,telephone=null,adresse=null,code_postal=null,ville=null,commune_naissance=null,email_myrole=null,lat=null,lng=null,geo_cle=null,date_naissance=null,logement_france=null,
  notes_internes=null,tags='{}',agent_nom=null,agent_email=null,agent_telephone=null,agent_agence=null,vehicule_marque=null,token_disponibilite=gen_random_uuid()
 where id=p_id;
 delete from public.figurant_sessions where figurant_id=p_id;
 delete from public.figurant_auth_tokens where figurant_id=p_id;
 delete from public.figurant_comptes where figurant_id=p_id;
 delete from public.push_subscriptions where figurant_id=p_id;
 delete from public.figurant_messages where figurant_id=p_id or booking_id in(select id from public.bookings where figurant_id=p_id) or candidature_id in(select id from public.candidatures where figurant_id=p_id);
 delete from public.figurant_indisponibilites where figurant_id=p_id;
 delete from public.figurant_liens where figurant_id=p_id;
 delete from public.candidature_reponses where candidature_id in(select id from public.candidatures where figurant_id=p_id);
 delete from public.candidature_etiquette_liens where candidature_id in(select id from public.candidatures where figurant_id=p_id);
 delete from public.lien_validation_votes where figurant_id=p_id or candidature_id in(select id from public.candidatures where figurant_id=p_id);
 delete from public.lien_validation_profils where candidature_id in(select id from public.candidatures where figurant_id=p_id);
 delete from public.partage_commentaires where figurant_id=p_id or candidature_id in(select id from public.candidatures where figurant_id=p_id) or casting_entry_id in(select id from public.casting_entries where figurant_id=p_id);
 delete from public.casting_avis where entry_id in(select id from public.casting_entries where figurant_id=p_id);
 delete from public.reserve_profils where figurant_id=p_id;
 update public.candidatures set message=null,date_naissance=null where figurant_id=p_id;
 update public.bookings set notes=null,covoiturage_role=null,covoiturage_lieu_depart=null,covoiturage_places_disponibles=null,covoiturage_conducteur_id=null where figurant_id=p_id;
 update public.bookings set covoiturage_conducteur_id=null where covoiturage_conducteur_id=p_id;
 update public.essayages set notes=null where figurant_id=p_id;
 update public.casting_presentiel_entries set notes=null where figurant_id=p_id;
 update public.casting_entries set notes=null,reponses='{}'::jsonb,request_token=gen_random_uuid(),visible_partage=false,photo_vignette_id=null,video_storage_paths='{}',video_labels='{}' where figurant_id=p_id;
 update public.notifications set titre='Profil anonymisé',lien=null where figurant_id=p_id;
 update public.textos_file set telephone='',destinataire='Profil anonymisé',message='',erreur=null,statut=case when statut='envoye' then statut else 'annule' end where figurant_id=p_id;
 update public.envoi_destinataires set erreur=null,token=gen_random_uuid() where figurant_id=p_id or booking_id in(select id from public.bookings where figurant_id=p_id);
 update public.minor_links set revoked_at=now() where dossier_id in(select id from public.minor_dossiers where figurant_id=p_id);
 update public.minor_documents set storage_path=null,filename=null,mime_type=null,state='requested',valid_until=null,reviewed_at=null,reviewed_by=null,guardian_fingerprint=null,internal_note=null where dossier_id in(select id from public.minor_dossiers where figurant_id=p_id);
 delete from public.minor_guardians where figurant_id=p_id;
 delete from public.projet_photos_choisies where figurant_id=p_id;
 delete from public.figurant_photos where figurant_id=p_id;
 return jsonb_build_object('figurant_id',p_id,'files',coalesce((select jsonb_agg(jsonb_build_object('bucket',q.bucket,'path',q.path) order by q.bucket,q.path) from public.rgpd_fichiers_a_effacer q where q.figurant_id=p_id),'[]'::jsonb));
end;
$fn$;
revoke all on function public.preparer_effacement_figurant(uuid,uuid) from public,anon,authenticated;
grant execute on function public.preparer_effacement_figurant(uuid,uuid) to service_role;
