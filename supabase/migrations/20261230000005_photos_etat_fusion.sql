-- Fusion de deux fiches (30/12/2026) : la fusion rattache au profil gardé chaque ligne de la fiche fusionnée. Comme
-- figurant_photos_etat n'a qu'une ligne par profil, elle était refusée dès que les deux fiches en avaient une.
-- Ici, la ligne du profil gardé reste (photos_maj_le est déjà recalculé par le déplacement des photos) et reprend la
-- demande de photos la plus récente ; l'autre ligne disparaît avec la fiche fusionnée.
create or replace function public.fusionner_photos_etat()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.figurant_id = old.figurant_id
     or not exists (select 1 from public.figurant_photos_etat e where e.figurant_id = new.figurant_id) then
    return new;
  end if;
  update public.figurant_photos_etat e
  set photos_demandees_le = greatest(e.photos_demandees_le, old.photos_demandees_le),
      photos_maj_le = greatest(e.photos_maj_le, old.photos_maj_le)
  where e.figurant_id = new.figurant_id;
  return null;
end;
$$;
revoke all on function public.fusionner_photos_etat() from public, anon, authenticated;

drop trigger if exists figurant_photos_etat_fusion on public.figurant_photos_etat;
create trigger figurant_photos_etat_fusion
before update of figurant_id on public.figurant_photos_etat
for each row execute function public.fusionner_photos_etat();
