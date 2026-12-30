-- Fusion de deux fiches interrogées dans le même sondage (30/12/2026) : une personne n'a qu'une ligne par sondage, la
-- fusion aurait donc été refusée. La ligne du profil gardé reste et reprend la réponse de l'autre si elle n'en a pas ;
-- l'autre ligne disparaît avec la fiche fusionnée.
create or replace function public.fusionner_sondage_destinataire()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.figurant_id = old.figurant_id or not exists (
    select 1 from public.sondage_dispos_destinataires d
    where d.sondage_id = old.sondage_id and d.figurant_id = new.figurant_id
  ) then
    return new;
  end if;
  update public.sondage_dispos_destinataires d
  set repondu_le = old.repondu_le, dispos = old.dispos
  where d.sondage_id = old.sondage_id and d.figurant_id = new.figurant_id
    and d.repondu_le is null and old.repondu_le is not null;
  return null;
end;
$$;
revoke all on function public.fusionner_sondage_destinataire() from public, anon, authenticated;

drop trigger if exists sondage_destinataires_fusion on public.sondage_dispos_destinataires;
create trigger sondage_destinataires_fusion
before update of figurant_id on public.sondage_dispos_destinataires
for each row execute function public.fusionner_sondage_destinataire();
