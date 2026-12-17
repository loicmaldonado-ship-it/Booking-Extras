-- Allègement des vidéos de casting : il doit pouvoir remplacer le fichier APRÈS l'envoi (17/12/2026, Loïc : « dès qu'on
-- lance une vidéo y'a de l'attente »).
--
-- Constat sur le vrai site : 422 allègements refusés avec « Dépôt de casting fermé : recharge le lien ». Le verrou du
-- stockage (20261026210247) refuse toute écriture sur une vidéo déposée par le lien public dès que la personne a
-- transmis son envoi — y compris le remplacement du fichier par sa version allégée, fait par le serveur une à trois
-- minutes après le dépôt, donc presque toujours après le clic sur « Envoyer ». Les vidéos restaient à leur poids
-- d'origine (65 Mo en moyenne, souvent plus de 100 Mo).
--
-- Seule exception ajoutée : la vidéo que l'allègement est en train de traiter. Le serveur la réserve dans
-- casting_videos_allegees (statut « en_cours », table réservée au rôle de service) juste avant de la télécharger ;
-- le verrou laisse passer l'écriture sur ce chemin précis, pendant dix minutes au plus. Tout le reste est inchangé :
-- photos, autres vidéos, envoi déjà transmis, date limite. La fonction est reprise telle quelle de 20261216000001,
-- avec ce seul bloc en plus.
create or replace function public.enforce_public_casting_storage_state()
returns trigger language plpgsql security definer set search_path='' as $fn$
declare entry_text text; candidate_text text; casting public.casting_entries; deadline date;
 uuid_pattern constant text:='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
begin
 if new.bucket_id='casting-videos' then
  entry_text:=substring(new.name from ('(?i)^'||uuid_pattern||'/('||uuid_pattern||')-video-[0-9]+-'||uuid_pattern||'\.mp4$'));
 elsif new.bucket_id='figurant-photos' then
  entry_text:=substring(new.name from ('(?i)^'||uuid_pattern||'/casting-('||uuid_pattern||')-.*-'||uuid_pattern||'\.jpg$'));
 else return new;
 end if;
 if entry_text is null then return new; end if;
 -- Version allégée d'une vidéo en cours de traitement par le serveur : remplacement autorisé.
 if new.bucket_id='casting-videos' and exists(
  select 1 from public.casting_videos_allegees a
  where a.path=new.name and a.statut='en_cours' and a.updated_at>now()-interval '10 minutes'
 ) then
  return new;
 end if;
 candidate_text:=split_part(new.name,'/',1);
 select * into casting from public.casting_entries where id=entry_text::uuid and figurant_id=candidate_text::uuid for share;
 if not found or casting.submitted_at is not null then
  raise exception 'Dépôt de casting fermé : recharge le lien' using errcode='42501';
 end if;
 select date_limite_envoi into deadline from public.casting_roles where id=casting.role_id for share;
 -- Date repoussée pour cette personne (rappel de selftape) : seulement plus tard que celle du rôle.
 if deadline is not null and casting.date_limite_perso is not null and casting.date_limite_perso>deadline then
  deadline:=casting.date_limite_perso;
 end if;
 if deadline is not null and deadline<(now() at time zone 'UTC')::date then
  raise exception 'Date limite du dépôt dépassée' using errcode='42501';
 end if;
 return new;
end $fn$;
revoke all on function public.enforce_public_casting_storage_state() from public,anon,authenticated;
