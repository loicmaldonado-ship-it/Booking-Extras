-- Mineurs (27/12/2026) : un lien production PAR PROJET. La production voit tous les enfants du projet, où en est
-- chaque dossier, télécharge les pièces et peut déposer une pièce manquante. Elle ne valide rien : la vérification
-- reste à l'équipe casting. 7 jours, allongeable (60 jours au plus depuis la création), 200 dépôts au plus.
create table public.minor_project_links (
 id uuid primary key default gen_random_uuid(),
 projet_id uuid not null references public.projets(id) on delete cascade,
 token_hash text not null unique check(token_hash ~ '^[0-9a-f]{64}$'),
 expires_at timestamptz not null default now()+interval '7 days',
 revoked_at timestamptz,
 upload_count integer not null default 0 check(upload_count between 0 and 200),
 created_by uuid references public.profiles(id) on delete set null,
 created_at timestamptz not null default now(),
 check(expires_at>created_at and expires_at<=created_at+interval '60 days')
);
create index minor_project_links_projet on public.minor_project_links(projet_id);
create index minor_project_links_auteur on public.minor_project_links(created_by);
alter table public.minor_project_links enable row level security;
revoke all on table public.minor_project_links from public,anon,authenticated;
grant select,insert,update,delete on table public.minor_project_links to service_role;

-- Dépôt d'une pièce par la production : même garde-fous que le dépôt des parents (lien vivant, dossier du projet,
-- pièce attendue, fichier bien présent), dans une seule transaction. Rend l'ancien fichier à retirer.
create or replace function public.commit_minor_project_upload(p_hash text,p_dossier uuid,p_key text,p_path text,p_filename text,p_mime text)
returns text language plpgsql security invoker set search_path='' as $fn$
declare link public.minor_project_links; needs_drieets boolean; old_path text;
begin
 select * into link from public.minor_project_links where token_hash=p_hash for update;
 if not found or link.revoked_at is not null or link.expires_at<=now() or link.upload_count>=200 then raise exception 'Lien invalide ou expiré'; end if;
 select f.date_naissance>coalesce(d.tournage_debut,(now() at time zone 'Europe/Paris')::date)-interval '16 years' into needs_drieets
 from public.minor_dossiers d join public.figurants f on f.id=d.figurant_id where d.id=p_dossier and d.projet_id=link.projet_id;
 if not found then raise exception 'Dossier hors du projet'; end if;
 if p_key<>'guardian_1' and (not coalesce(needs_drieets,false) or not exists(select 1 from public.minor_requirements where projet_id=link.projet_id and active and 'extra_'||id=p_key)) then raise exception 'Pièce non autorisée'; end if;
 if p_path not like p_dossier::text||'/%' or not exists(select 1 from storage.objects where bucket_id='minor-documents' and name=p_path) then raise exception 'Fichier introuvable'; end if;
 update public.minor_project_links set upload_count=upload_count+1 where id=link.id;
 select storage_path into old_path from public.minor_documents where dossier_id=p_dossier and source_key=p_key for update;
 insert into public.minor_documents(dossier_id,source_key,storage_path,filename,mime_type,state)
 values(p_dossier,p_key,p_path,p_filename,p_mime,'received')
 on conflict(dossier_id,source_key) do update set storage_path=excluded.storage_path,filename=excluded.filename,mime_type=excluded.mime_type,state='received',valid_until=null,internal_note=null,reviewed_at=null,reviewed_by=null,guardian_fingerprint=null,updated_at=now();
 return old_path;
end;
$fn$;
revoke all on function public.commit_minor_project_upload(text,uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.commit_minor_project_upload(text,uuid,text,text,text,text) to service_role;
notify pgrst,'reload schema';
