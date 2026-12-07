-- Garde-fou : une personne = une seule fiche (07/12/2026, demande de Loïc).
--
-- Une fiche comédien·ne (base privée d'une équipe) ne peut pas porter l'email d'une fiche avec compte : c'est la même
-- personne, et sa fiche avec compte doit être reprise (cochée « aussi comédien·ne »). Le 07/12, une fenêtre de l'appli
-- restée ouverte sur l'ancienne version a encore créé 7 fiches en double après la mise en ligne de la correction :
-- la base refuse désormais ces doublons, quelle que soit la version de l'appli qui les envoie.
create or replace function public.refuser_fiche_comedien_doublon()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- En modification, seulement si l'email ou la case comédien·ne change (une fiche ancienne reste modifiable).
  if tg_op = 'UPDATE' and new.email is not distinct from old.email and new.est_comedien is not distinct from old.est_comedien then
    return new;
  end if;
  if new.est_comedien and new.email is not null and btrim(new.email) <> '' and exists (
    select 1 from public.figurants f
    where f.id <> new.id and f.acces_compte and not f.est_comedien and lower(f.email) = lower(btrim(new.email))
  ) then
    raise exception 'Cette personne a déjà une fiche avec compte : ferme et rouvre l''appli, puis recommence.'
      using errcode = 'P0001', hint = 'fiche_avec_compte';
  end if;
  return new;
end;
$$;

drop trigger if exists figurants_refuser_comedien_doublon on public.figurants;
create trigger figurants_refuser_comedien_doublon
  before insert or update of email, est_comedien on public.figurants
  for each row execute function public.refuser_fiche_comedien_doublon();
