-- 30/12/2026, Loïc : « il faut qu'on puisse avoir les gosses dans les journées sinon on sait plus où on en est ».
-- Un·e mineur·e peut entrer dans une journée de booking même si son dossier n'est pas encore complet : la journée, sa
-- carte et sa fiche disent où en est le dossier (avertissements). La convocation suit la même règle (Loïc, le même
-- jour : « convocation en avertissement aussi ») : elle part, et la fenêtre d'envoi rappelle l'état du dossier.
-- Ce qui ne change pas : la date de naissance reste obligatoire pour booker et pour convoquer qui que ce soit, et une
-- convocation doit toujours correspondre au booking de la bonne personne sur le bon projet.
create or replace function public.enforce_minor_booking()
returns trigger language plpgsql security definer set search_path='' as $fn$
declare birth date;
begin
 if new.statut='annulé' then return new; end if;
 select date_naissance into birth from public.figurants where id=new.figurant_id;
 if birth is null or birth>new.date then raise exception 'Date de naissance valide obligatoire avant booking : complète la fiche profil' using errcode='23514'; end if;
 return new;
end;
$fn$;
revoke all on function public.enforce_minor_booking() from public,anon,authenticated;

create or replace function public.enforce_minor_convocation()
returns trigger language plpgsql security definer set search_path='' as $fn$
declare booking public.bookings; birth date;
begin
 if new.sender<>'staff' or new.categorie is distinct from 'convocation' or new.booking_id is null then return new; end if;
 select * into booking from public.bookings where id=new.booking_id;
 if not found or booking.figurant_id<>new.figurant_id or new.projet_id is distinct from booking.projet_id then raise exception 'Booking incompatible avec le message' using errcode='23514'; end if;
 select date_naissance into birth from public.figurants where id=booking.figurant_id;
 if birth is null or birth>booking.date then raise exception 'Date de naissance valide obligatoire avant convocation : complète la fiche profil' using errcode='23514'; end if;
 return new;
end;
$fn$;
revoke all on function public.enforce_minor_convocation() from public,anon,authenticated;

-- Avis de la commission DRIEETS (Loïc, 30/12/2026 : « une fois commission passée on peut mettre favorable ou pas »).
-- Vide tant qu'il n'est pas renseigné. La table reste fermée aux comptes (lecture et écriture par le serveur seulement).
alter table public.minor_dossiers add column if not exists commission_avis text check (commission_avis in ('favorable','defavorable'));
notify pgrst,'reload schema';
