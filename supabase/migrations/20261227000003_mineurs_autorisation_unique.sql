-- Mineurs (27/12/2026, décision de Loïc) : une seule autorisation parentale par enfant, comme le modèle officiel de la
-- DRIEETS (une feuille signée par les deux représentants, et par l'enfant de plus de 13 ans). Elle garde la clé
-- 'guardian_1' ; l'ancienne pièce 'guardian_2' n'est plus exigée (les fichiers déjà déposés restent consultables).

-- L'empreinte de l'autorisation couvre maintenant les DEUX représentants : changer les coordonnées de l'un ou de
-- l'autre oblige à revalider. Conséquence voulue : les autorisations validées avant ce jour (signées par un seul
-- représentant) repassent « à revalider ».
create or replace function public.minor_guardian_fingerprint(p_id uuid,p_position integer)
returns text language sql stable security invoker set search_path='' as $fn$
 select case when p_position=1
  then (select md5(string_agg((to_jsonb(g)-'updated_at'-'figurant_id')::text,'|' order by g.position)) from public.minor_guardians g where g.figurant_id=p_id)
  else (select md5((to_jsonb(g)-'updated_at'-'figurant_id')::text) from public.minor_guardians g where g.figurant_id=p_id and g.position=p_position) end;
$fn$;

create or replace function public.minor_dossier_complete(p_project uuid,p_child uuid,p_date date)
returns boolean language plpgsql stable security definer set search_path='' as $fn$
declare birth date; dossier public.minor_dossiers; document public.minor_documents; key text;
begin
 select date_naissance into birth from public.figurants where id=p_child;
 if birth is null or birth>p_date then return false; end if;
 if birth<=p_date-interval '18 years' then return true; end if;
 if not public.minor_guardians_complete(p_child) then return false; end if;
 select * into dossier from public.minor_dossiers where projet_id=p_project and figurant_id=p_child;
 if not found then return false; end if;
 if birth>p_date-interval '16 years' and (dossier.commission_date is null or dossier.tournage_debut is null or dossier.tournage_fin is null or p_date not between dossier.tournage_debut and dossier.tournage_fin) then return false; end if;
 select * into document from public.minor_documents where dossier_id=dossier.id and source_key='guardian_1';
 if not found or document.state<>'validated' or document.storage_path is null or not exists(select 1 from storage.objects where bucket_id='minor-documents' and name=document.storage_path) or (document.valid_until is not null and document.valid_until<p_date)
   or document.guardian_fingerprint is distinct from public.minor_guardian_fingerprint(p_child,1) then return false; end if;
 if birth>p_date-interval '16 years' then
 for key in select 'extra_'||id from public.minor_requirements where projet_id=p_project and active and required loop
  select * into document from public.minor_documents where dossier_id=dossier.id and source_key=key;
  if not found or document.state<>'validated' or document.storage_path is null or not exists(select 1 from storage.objects where bucket_id='minor-documents' and name=document.storage_path) or (document.valid_until is not null and document.valid_until<p_date) then return false; end if;
 end loop;
 end if;
 return true;
end;
$fn$;

-- Dépôt : le lien de l'un ou l'autre représentant dépose la même autorisation (clé 'guardian_1').
create or replace function public.consume_minor_upload(p_hash text,p_key text)
returns uuid language plpgsql security invoker set search_path='' as $fn$
declare link public.minor_links; project uuid; needs_drieets boolean;
begin
 select * into link from public.minor_links where token_hash=p_hash for update;
 if not found or link.revoked_at is not null or link.expires_at<=now() or link.kind='production' or link.upload_count>=30 then return null; end if;
 select d.projet_id,f.date_naissance>coalesce(d.tournage_debut,(now() at time zone 'Europe/Paris')::date)-interval '16 years' into project,needs_drieets from public.minor_dossiers d join public.figurants f on f.id=d.figurant_id where d.id=link.dossier_id;
 if p_key<>'guardian_1' and (not coalesce(needs_drieets,false) or not exists(select 1 from public.minor_requirements where projet_id=project and active and 'extra_'||id=p_key)) then return null; end if;
 update public.minor_links set upload_count=upload_count+1 where id=link.id;
 return link.dossier_id;
end;
$fn$;

create or replace function public.commit_minor_upload(p_hash text,p_key text,p_path text,p_filename text,p_mime text)
returns text language plpgsql security invoker set search_path='' as $fn$
declare link public.minor_links; project uuid; needs_drieets boolean; old_path text;
begin
 select * into link from public.minor_links where token_hash=p_hash for update;
 if not found or link.revoked_at is not null or link.expires_at<=now() or link.kind='production' or link.upload_count=0 then raise exception 'Lien invalide ou expiré'; end if;
 select d.projet_id,f.date_naissance>coalesce(d.tournage_debut,(now() at time zone 'Europe/Paris')::date)-interval '16 years' into project,needs_drieets from public.minor_dossiers d join public.figurants f on f.id=d.figurant_id where d.id=link.dossier_id;
 if p_key<>'guardian_1' and (not coalesce(needs_drieets,false) or not exists(select 1 from public.minor_requirements where projet_id=project and active and 'extra_'||id=p_key)) then raise exception 'Pièce non autorisée'; end if;
 if p_path not like link.dossier_id::text||'/%' or not exists(select 1 from storage.objects where bucket_id='minor-documents' and name=p_path) then raise exception 'Fichier introuvable'; end if;
 select storage_path into old_path from public.minor_documents where dossier_id=link.dossier_id and source_key=p_key for update;
 insert into public.minor_documents(dossier_id,source_key,storage_path,filename,mime_type,state)
 values(link.dossier_id,p_key,p_path,p_filename,p_mime,'received')
 on conflict(dossier_id,source_key) do update set storage_path=excluded.storage_path,filename=excluded.filename,mime_type=excluded.mime_type,state='received',valid_until=null,internal_note=null,reviewed_at=null,reviewed_by=null,guardian_fingerprint=null,updated_at=now();
 return old_path;
end;
$fn$;
notify pgrst,'reload schema';
