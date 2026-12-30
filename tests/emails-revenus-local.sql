-- « Mail revenu » suit l'adresse : corriger la fiche l'efface, sauf si une autre fiche porte la même. Dernier échange :
-- une ligne par personne, jamais un message d'un autre projet.
do $test$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); autre uuid:=gen_random_uuid(); r record;
 project uuid:='00000000-0000-4000-8000-0000000070e0'; m text:='retour-'||gen_random_uuid()||'@example.test'; ag text:='agent-'||gen_random_uuid()||'@example.test';
begin begin
 insert into public.figurants(id,prenom,nom,date_naissance,email,agent_email) values(a,'Retour','Un','1990-01-01',initcap(m),ag),(b,'Retour','Deux','1990-01-01',null,ag);
 insert into public.emails_revenus(email,revenu_le,raison) values(m,now(),'introuvable'),(ag,now(),'pleine');
 update public.figurants set ville='Paris' where id=a;
 assert (select count(*)=2 from public.emails_revenus where email in(m,ag)),'Alerte perdue sans changement d''adresse';
 update public.figurants set email='corrige-'||m, agent_email=null where id=a;
 assert not exists(select 1 from public.emails_revenus where email=m),'Alerte gardée après correction';
 assert exists(select 1 from public.emails_revenus where email=ag),'Alerte de l''agent perdue alors qu''une autre fiche la porte';
 delete from public.figurants where id=b;
 assert not exists(select 1 from public.emails_revenus where email=ag),'Adresse gardée sans aucune fiche';

 insert into public.projets(id,nom) values(autre,'Autre projet');
 insert into public.figurant_messages(figurant_id,projet_id,sender,corps,categorie,created_at) values
  (a,project,'staff','ancien','libre',now()-interval '3 days'),(a,project,'staff','convocation','convocation',now()-interval '1 day'),
  (a,autre,'staff','ailleurs','libre',now()),(a,project,'staff','lien','espace_perso',now());
 select * into strict r from public.derniers_echanges(project,array[a]);
 assert r.sens='envoi' and r.categorie='convocation','Mauvais dernier échange';
 insert into public.figurant_messages(figurant_id,projet_id,sender,corps,categorie,mail_message_id) values(a,project,'figurant','ok','libre','sms:'||a);
 select * into strict r from public.derniers_echanges(project,array[a]);
 assert r.sens='reponse' and r.canal='texto','Réponse par texto ignorée';
 assert not has_function_privilege('authenticated','public.derniers_echanges(uuid,uuid[])','EXECUTE'),'Fonction ouverte aux comptes';
 assert not has_table_privilege('authenticated','public.emails_revenus','SELECT'),'Table ouverte aux comptes';
 raise exception using errcode='ZX001',message='rollback fixtures';
 exception when sqlstate 'ZX001' then null; end;
end $test$;
