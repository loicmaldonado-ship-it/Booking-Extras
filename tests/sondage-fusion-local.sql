-- Fusion de deux fiches présentes dans le même sondage de disponibilités : acceptée, la réponse est gardée.
do $test$
declare kept uuid:=gen_random_uuid(); merged uuid:=gen_random_uuid(); session_id uuid:=gen_random_uuid(); s1 uuid:=gen_random_uuid(); s2 uuid:=gen_random_uuid();
 actor uuid:='00000000-0000-4000-8000-00000000c0c0'; project uuid:='00000000-0000-4000-8000-0000000070e0'; jour date:=current_date+20;
begin begin
 insert into public.figurants(id,prenom,nom,date_naissance) values(kept,'Sondage','Gardée','1990-01-01'),(merged,'Sondage','Source','1990-01-01');
 insert into public.sondages_dispos(id,projet_id,dates) values(s1,project,array[jour]),(s2,project,array[jour]);
 insert into public.sondage_dispos_destinataires(sondage_id,figurant_id,repondu_le,dispos) values
  (s1,kept,null,'{}'),(s1,merged,now(),array[jour]),(s2,merged,now(),array[jour]);
 insert into auth.sessions(id,user_id,created_at) values(session_id,actor,now());
 perform set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated','session_id',session_id)::text,true);
 set local role authenticated;
 perform public.merge_figurants_atomique(kept,merged);
 reset role;
 assert not exists(select 1 from public.figurants where id=merged),'Fusion refusée';
 assert (select count(*)=2 from public.sondage_dispos_destinataires where figurant_id=kept and repondu_le is not null and dispos=array[jour]),'Réponse au sondage perdue';
 assert (select count(*)=2 from public.sondage_dispos_destinataires where sondage_id in(s1,s2)),'Destinataire en double';
 raise exception using errcode='ZX001',message='rollback fixtures';
 exception when sqlstate 'ZX001' then null; end;
end $test$;
