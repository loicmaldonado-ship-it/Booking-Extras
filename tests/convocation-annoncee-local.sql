-- « ⚠️ Ça a changé depuis l'envoi » : l'heure et le lieu annoncés sont notés quand la convocation ou le message part.
do $test$
declare f uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); e uuid:=gen_random_uuid(); d uuid:=gen_random_uuid(); d2 uuid:=gen_random_uuid();
 project uuid:='00000000-0000-4000-8000-0000000070e0'; jour date:=current_date+31; x public.bookings; n integer;
begin begin
 insert into public.figurants(id,prenom,nom,date_naissance) values(f,'Annonce','Essai','1990-01-01');
 update public.projets set lieu='Lieu du projet' where id=project;
 insert into public.bookings(id,figurant_id,projet_id,date,heure_convocation,statut) values(b,f,project,jour,'07:00','confirmé');
 select * into x from public.bookings where id=b;
 assert x.annonce_le is null,'Rien n''est annoncé avant la convocation';
 update public.bookings set convocation_envoyee=true,convocation_envoyee_le=now() where id=b;
 select * into x from public.bookings where id=b;
 assert x.annonce_le is not null and x.heure_annoncee='07:00' and x.lieu_annonce='Lieu du projet','Heure et lieu de la convocation';
 -- L'heure change à la main : ce qui a été annoncé reste.
 update public.bookings set heure_convocation='07:30' where id=b;
 select * into x from public.bookings where id=b;
 assert x.heure_annoncee='07:00','L''ancienne heure doit rester';
 -- Fiche du booking enregistrée avec la case convocation toujours cochée : pas une nouvelle convocation.
 update public.bookings set convocation_envoyee=true,notes='x' where id=b;
 select * into x from public.bookings where id=b;
 assert x.heure_annoncee='07:00','Enregistrer la fiche ne vaut pas convocation';
 -- Message qui annonce la nouvelle heure : rien tant qu'il n'est pas parti, puis noté.
 insert into public.envois(id,projet_id,date,titre,sujet,corps,canal) values(e,project,jour,'t','s','c','email');
 insert into public.envoi_destinataires(id,envoi_id,figurant_id,booking_id,annonce) values(d,e,f,b,'{"heure":"07:30"}');
 update public.envoi_destinataires set erreur='panne' where id=d;
 select * into x from public.bookings where id=b;
 assert x.heure_annoncee='07:00','Un message en échec n''annonce rien';
 update public.envoi_destinataires set envoye_le=now() where id=d;
 select * into x from public.bookings where id=b;
 assert x.heure_annoncee='07:30' and x.lieu_annonce='Lieu du projet','Nouvelle heure annoncée, lieu inchangé';
 -- Relance : elle redit l'heure du jour.
 update public.bookings set heure_convocation='08:15' where id=b;
 update public.envoi_destinataires set relances=1,derniere_relance_le=now()+interval '1 minute' where id=d;
 select * into x from public.bookings where id=b;
 assert x.heure_annoncee='08:15','La relance redit l''heure du jour';
 -- Message libre (sans annonce) : ne change rien. Nouveau lieu de la journée, puis « déjà prévenu·e ».
 update public.bookings set heure_convocation='09:00' where id=b;
 insert into public.journees(projet_id,date,lieu) values(project,jour,'Parking nord');
 insert into public.envois(id,projet_id,date,titre,sujet,corps,canal) values(gen_random_uuid(),project,jour,'t','s','c','email') returning id into e;
 insert into public.envoi_destinataires(id,envoi_id,figurant_id,booking_id) values(d2,e,f,b);
 update public.envoi_destinataires set envoye_le=now() where id=d2;
 select * into x from public.bookings where id=b;
 assert x.heure_annoncee='08:15' and x.lieu_annonce='Lieu du projet','Un message libre n''annonce rien';
 select public.annonce_a_jour(array[b]) into n;
 select * into x from public.bookings where id=b;
 assert n=1 and x.heure_annoncee='09:00' and x.lieu_annonce='Parking nord','Déjà prévenu·e';
 -- Convocation remise à zéro : tout est oublié.
 update public.bookings set convocation_envoyee=false,convocation_envoyee_le=null where id=b;
 select * into x from public.bookings where id=b;
 assert x.annonce_le is null and x.heure_annoncee is null and x.lieu_annonce is null,'Remise à zéro';
 assert not has_function_privilege('authenticated','public.annonce_a_jour(uuid[])','execute') and not has_table_privilege('authenticated','public.reponses_pretes','select'),'Droits';
 raise exception using errcode='ZX001',message='rollback fixtures';
 exception when sqlstate 'ZX001' then null; end;
end $test$;
