-- « ⚠️ Ça a changé depuis l'envoi » (31/12/2026) : l'heure et le lieu tels que la personne les a reçus, gardés sur son
-- booking au moment où la convocation part. S'ils ne correspondent plus à la journée, sa carte le dit.
alter table public.bookings
  add column if not exists annonce_le timestamptz,
  add column if not exists heure_annoncee time,
  add column if not exists lieu_annonce text;
comment on column public.bookings.annonce_le is 'Quand l''heure et le lieu ont été annoncés à la personne (null : rien d''enregistré, donc aucune alerte).';

-- Ce qu'un message suivi annonce : {"heure":"07:30","lieu":"…"} (une clé absente = le message n'en parle pas).
alter table public.envoi_destinataires add column if not exists annonce jsonb;
alter table public.envoi_destinataires drop constraint if exists envoi_destinataires_annonce_objet;
alter table public.envoi_destinataires add constraint envoi_destinataires_annonce_objet check (annonce is null or jsonb_typeof(annonce) = 'object');

-- Le lieu de rendez-vous d'une journée : le sien, sinon celui du projet (même règle que la convocation).
create or replace function public.lieu_de_rendez_vous(p_projet uuid, p_date date)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select nullif(btrim(j.lieu), '') from public.journees j where j.projet_id = p_projet and j.date = p_date limit 1),
    (select nullif(btrim(p.lieu), '') from public.projets p where p.id = p_projet)
  );
$$;
revoke all on function public.lieu_de_rendez_vous(uuid, date) from public, anon, authenticated;
grant execute on function public.lieu_de_rendez_vous(uuid, date) to service_role;

-- La convocation part (ou repart) : on note l'heure et le lieu du moment. Elle est réinitialisée : on oublie tout.
create or replace function public.noter_convocation_annoncee()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(new.convocation_envoyee, false) then
    new.annonce_le := null; new.heure_annoncee := null; new.lieu_annonce := null;
    return new;
  end if;
  if tg_op = 'INSERT' then
    -- Ligne remise depuis la corbeille : elle garde ce qui avait été annoncé.
    if new.annonce_le is not null then return new; end if;
  elsif coalesce(old.convocation_envoyee, false) and new.convocation_envoyee_le is not distinct from old.convocation_envoyee_le then
    return new;
  end if;
  new.annonce_le := now();
  new.heure_annoncee := new.heure_convocation;
  new.lieu_annonce := public.lieu_de_rendez_vous(new.projet_id, new.date);
  return new;
end;
$$;
revoke all on function public.noter_convocation_annoncee() from public, anon, authenticated;
drop trigger if exists bookings_convocation_annoncee on public.bookings;
create trigger bookings_convocation_annoncee
before insert or update of convocation_envoyee, convocation_envoyee_le on public.bookings
for each row execute function public.noter_convocation_annoncee();

-- Un message qui annonce une nouvelle heure ou un nouveau lieu est vraiment parti : c'est ce que la personne sait
-- désormais. Une relance réécrit le message avec l'heure et le lieu du jour : on note ceux-là.
create or replace function public.noter_annonce_envoyee()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.annonce is null or new.booking_id is null then return null; end if;
  if new.envoye_le is not null and old.envoye_le is null then
    update public.bookings b set
      annonce_le = now(),
      heure_annoncee = case when new.annonce ? 'heure' then (new.annonce ->> 'heure')::time else b.heure_annoncee end,
      lieu_annonce = case when new.annonce ? 'lieu' then new.annonce ->> 'lieu' else b.lieu_annonce end
    where b.id = new.booking_id and b.convocation_envoyee;
  elsif new.derniere_relance_le is distinct from old.derniere_relance_le and new.derniere_relance_le is not null then
    update public.bookings b set
      annonce_le = now(),
      heure_annoncee = case when new.annonce ? 'heure' then b.heure_convocation else b.heure_annoncee end,
      lieu_annonce = case when new.annonce ? 'lieu' then public.lieu_de_rendez_vous(b.projet_id, b.date) else b.lieu_annonce end
    where b.id = new.booking_id and b.convocation_envoyee;
  end if;
  return null;
end;
$$;
revoke all on function public.noter_annonce_envoyee() from public, anon, authenticated;
drop trigger if exists envoi_destinataires_annonce on public.envoi_destinataires;
create trigger envoi_destinataires_annonce
after update of envoye_le, derniere_relance_le on public.envoi_destinataires
for each row execute function public.noter_annonce_envoyee();

-- « ✓ Déjà prévenu·e » : la personne l'a su autrement (téléphone, plateau).
create or replace function public.annonce_a_jour(p_bookings uuid[])
returns integer language sql security definer set search_path = '' as $$
  with maj as (
    update public.bookings b set
      annonce_le = now(),
      heure_annoncee = b.heure_convocation,
      lieu_annonce = public.lieu_de_rendez_vous(b.projet_id, b.date)
    where b.id = any(p_bookings) and b.convocation_envoyee
    returning 1
  ) select count(*)::integer from maj;
$$;
revoke all on function public.annonce_a_jour(uuid[]) from public, anon, authenticated;
grant execute on function public.annonce_a_jour(uuid[]) to service_role;

-- Convocations déjà parties pour des journées à venir : on part de l'heure et du lieu d'aujourd'hui. Seuls les
-- changements faits à partir de maintenant seront signalés (ce qui a été écrit avant n'est pas connu).
update public.bookings b set
  annonce_le = now(),
  heure_annoncee = b.heure_convocation,
  lieu_annonce = public.lieu_de_rendez_vous(b.projet_id, b.date)
where b.convocation_envoyee and b.annonce_le is null and b.date >= current_date;
