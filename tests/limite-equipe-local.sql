-- Connexion de l'équipe : limites par paire, compte et connexion internet ; un essai réussi est rendu.
do $test$
declare i integer; c text:=repeat('1',64); r text:=repeat('2',64); p text:=repeat('3',64);
begin begin
 delete from public.candidate_auth_attempts;
 for i in 1..6 loop assert public.consommer_limite_equipe('connexion',c,r,p),'Essai autorisé refusé'; end loop;
 assert not public.consommer_limite_equipe('connexion',c,r,p),'Septième essai autorisé';
 assert public.consommer_limite_equipe('connexion',c,repeat('4',64),repeat('5',64)),'Compte bloqué partout dès 6 essais depuis un seul endroit';
 update public.candidate_auth_attempts set period_started_at=now()-interval '16 minutes';
 assert public.consommer_limite_equipe('connexion',c,r,p),'Fenêtre expirée non réouverte';
 delete from public.candidate_auth_attempts;
 for i in 1..30 loop assert public.consommer_limite_equipe('connexion',c,lpad(to_hex(1000+i),64,'0'),lpad(to_hex(2000+i),64,'0')),'Limite compte prématurée'; end loop;
 assert not public.consommer_limite_equipe('connexion',c,r,p),'Changer de connexion contourne la limite du compte';
 delete from public.candidate_auth_attempts;
 for i in 1..60 loop assert public.consommer_limite_equipe('connexion',lpad(to_hex(1000+i),64,'0'),r,lpad(to_hex(2000+i),64,'0')),'Limite réseau prématurée'; end loop;
 assert not public.consommer_limite_equipe('connexion',c,r,p),'Changer de compte contourne la limite réseau';
 delete from public.candidate_auth_attempts;
 for i in 1..200 loop
  assert public.consommer_limite_equipe('connexion',c,r,p),'Des connexions réussies finissent par bloquer';
  perform public.rendre_limite_equipe(c,r,p);
 end loop;
 delete from public.candidate_auth_attempts;
 for i in 1..5 loop perform public.consommer_limite_equipe('connexion',c,r,p); end loop;
 perform public.rendre_limite_equipe(c,r,p);
 assert (select attempts from public.candidate_auth_attempts where key_hash=p)=0,'Paire non remise à zéro';
 assert (select attempts from public.candidate_auth_attempts where key_hash=r)=4,'Une réussite efface les échecs du réseau';
 delete from public.candidate_auth_attempts;
 for i in 1..5 loop assert public.consommer_limite_equipe('oubli',c,r,p),'Demande de lien refusée trop tôt'; end loop;
 assert not public.consommer_limite_equipe('oubli',c,r,p),'Sixième demande de lien autorisée';
 assert not public.consommer_limite_equipe('autre',c,r,repeat('6',64)),'Usage inconnu accepté';
 assert not public.consommer_limite_equipe(null,c,r,p),'Usage nul accepté';
 assert not public.consommer_limite_equipe('connexion',null,r,p),'Clé nulle acceptée';
 assert not public.consommer_limite_equipe('connexion','pas-un-hash',r,p),'Clé invalide acceptée';
 assert not public.consommer_limite_equipe('connexion',c,c,p),'Clés identiques acceptées';
 assert not has_function_privilege('anon','public.consommer_limite_equipe(text,text,text,text)','execute'),'Fonction appelable anonymement';
 assert not has_function_privilege('authenticated','public.consommer_limite_equipe(text,text,text,text)','execute'),'Fonction appelable par une session';
 assert not has_function_privilege('anon','public.rendre_limite_equipe(text,text,text)','execute'),'Remise à zéro appelable anonymement';
 assert not has_function_privilege('authenticated','public.rendre_limite_equipe(text,text,text)','execute'),'Remise à zéro appelable par une session';
 raise exception using errcode='ZX001',message='Rollback fixtures';
exception when sqlstate 'ZX001' then raise notice 'PASS limite équipe : paire, compte, réseau, fenêtre, réussites rendues, usages, droits';
end; end $test$;
