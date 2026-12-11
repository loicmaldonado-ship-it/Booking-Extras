-- Trace des personnes qui ne viennent plus (11/12/2026, demande de Loïc) : « garder la trace des gens annulés,
-- supprimés, désistés, pour que l'équipe costume ne continue pas à essayer de les contacter ».
--
-- Jusqu'ici, un booking supprimé ne laissait rien, et rien ne disait qu'un booking annulé avait d'abord été confirmé.
-- Ce journal note, pour une personne et une journée :
--   - le passage à « Annulé », « Indisponible », « À annuler » ou « À REBOOKER » depuis un autre statut ;
--   - la suppression du booking (motif « supprimé »).
-- Il ne sert qu'à l'affichage (espace costume, liens Documents) : aucune règle métier n'en dépend. Les traces partent
-- avec le projet ou avec la fiche de la personne (cascade), donc avec l'effacement RGPD.

create table public.booking_sorties (
  id uuid primary key default gen_random_uuid(),
  projet_id uuid not null references public.projets (id) on delete cascade,
  figurant_id uuid not null references public.figurants (id) on delete cascade,
  date date not null,
  statut_avant text not null,
  motif text not null check (motif in ('annulé', 'indisponible', 'a_annuler', 'a_rebooker', 'supprimé')),
  le timestamptz not null default now()
);
create index booking_sorties_projet_date_idx on public.booking_sorties (projet_id, date);
create index booking_sorties_figurant_idx on public.booking_sorties (figurant_id);

alter table public.booking_sorties enable row level security;
create policy "lecture par projet" on public.booking_sorties for select to authenticated
  using ((select public.is_owner()) or projet_id = any ((select public.projets_accessibles())::uuid[]));
grant select on public.booking_sorties to authenticated;
grant all on public.booking_sorties to service_role;

create or replace function public.tracer_sortie_booking() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    -- Projet ou fiche en cours de suppression (cascade) : plus rien à quoi rattacher la trace.
    if exists (select 1 from public.projets where id = old.projet_id)
       and exists (select 1 from public.figurants where id = old.figurant_id) then
      insert into public.booking_sorties (projet_id, figurant_id, date, statut_avant, motif)
      values (old.projet_id, old.figurant_id, old.date, old.statut, 'supprimé');
    end if;
    return old;
  end if;
  if new.statut in ('annulé', 'indisponible', 'a_annuler', 'a_rebooker')
     and old.statut not in ('annulé', 'indisponible', 'a_annuler', 'a_rebooker') then
    insert into public.booking_sorties (projet_id, figurant_id, date, statut_avant, motif)
    values (new.projet_id, new.figurant_id, new.date, old.statut, new.statut);
  end if;
  return new;
end $$;
revoke all on function public.tracer_sortie_booking() from public, anon, authenticated;

create trigger bookings_tracer_sortie_statut after update of statut on public.bookings
  for each row when (old.statut is distinct from new.statut) execute function public.tracer_sortie_booking();
create trigger bookings_tracer_sortie_suppression after delete on public.bookings
  for each row execute function public.tracer_sortie_booking();
