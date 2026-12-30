-- Photos à rafraîchir (30/12/2026, Loïc) : savoir de quand date la dernière photo d'une fiche, en demander de
-- nouvelles depuis la fiche, et voir si elles ont été refaites depuis.
-- Table à part (une ligne par profil) et non des colonnes sur « figurants » : toucher « figurants » déclenche
-- updated_at, et « Fiche mise à jour le » aurait affiché la date du jour pour tout le monde au remplissage.
create table if not exists public.figurant_photos_etat (
  figurant_id uuid primary key references public.figurants (id) on delete cascade,
  -- Jour (heure de Paris) où la dernière photo de la fiche a été ajoutée. Photos de la galerie seulement : ni les
  -- photos en tenue d'un projet, ni le véhicule, ni les photos envoyées pour un rôle.
  photos_maj_le date,
  -- Jour de la dernière demande « Merci d'ajouter des photos récentes » envoyée par l'équipe.
  photos_demandees_le date,
  -- Vrai quand une photo a été ajoutée le jour de la demande ou après.
  refaites boolean generated always as (
    photos_demandees_le is not null and photos_maj_le is not null and photos_maj_le >= photos_demandees_le
  ) stored
);

alter table public.figurant_photos_etat enable row level security;
revoke all on table public.figurant_photos_etat from public, anon, authenticated;
grant all on public.figurant_photos_etat to service_role;

create or replace function public.recalculer_photos_etat()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := coalesce(new.figurant_id, old.figurant_id);
  v_max date;
begin
  -- Fiche en cours de suppression (cascade) : rien à tenir à jour.
  if not exists (select 1 from public.figurants f where f.id = v_id) then
    return null;
  end if;
  select max((p.created_at at time zone 'Europe/Paris')::date) into v_max
  from public.figurant_photos p
  where p.figurant_id = v_id
    and p.type in ('portrait', 'pied', 'autre', 'selfie')
    and p.projet_id is null
    and p.casting_entry_id is null;
  insert into public.figurant_photos_etat (figurant_id, photos_maj_le)
  values (v_id, v_max)
  on conflict (figurant_id) do update set photos_maj_le = excluded.photos_maj_le;
  return null;
end;
$$;
revoke all on function public.recalculer_photos_etat() from public, anon, authenticated;

drop trigger if exists figurant_photos_etat_maj on public.figurant_photos;
create trigger figurant_photos_etat_maj
after insert or delete or update of type, projet_id, casting_entry_id, figurant_id on public.figurant_photos
for each row execute function public.recalculer_photos_etat();

-- Remplissage : une ligne par profil qui a au moins une photo de galerie.
insert into public.figurant_photos_etat (figurant_id, photos_maj_le)
select p.figurant_id, max((p.created_at at time zone 'Europe/Paris')::date)
from public.figurant_photos p
where p.type in ('portrait', 'pied', 'autre', 'selfie') and p.projet_id is null and p.casting_entry_id is null
group by p.figurant_id
on conflict (figurant_id) do update set photos_maj_le = excluded.photos_maj_le;

notify pgrst, 'reload schema';
