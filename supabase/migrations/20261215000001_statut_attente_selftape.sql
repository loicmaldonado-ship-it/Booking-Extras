-- Statut « En attente de selftape » (violet, casting uniquement, 15/12/2026) : dans le déroulant de statut des cartes du
-- Casting et des journées de présentiel. Absent des Bookings : seuls les profils « Validé » partent en booking.
alter table public.casting_entries drop constraint casting_entries_statut_check;
alter table public.casting_entries add constraint casting_entries_statut_check check (statut = any (array[
  'proposé', 'envoyé', 'attente_selftape', 'creneau_propose', 'attente_reponse_booking', 'a_relancer', 'doit_rappeler',
  'a_rappeler', 'attente_validation', 'valide', 'confirmé', 'indisponible', 'a_annuler', 'annulé', 'a_rebooker'
]));

alter table public.casting_presentiel_entries drop constraint casting_presentiel_entries_statut_check;
alter table public.casting_presentiel_entries add constraint casting_presentiel_entries_statut_check check (statut = any (array[
  'proposé', 'envoyé', 'attente_selftape', 'creneau_propose', 'attente_reponse_booking', 'a_relancer', 'doit_rappeler',
  'a_rappeler', 'attente_validation', 'valide', 'confirmé', 'indisponible', 'a_annuler', 'annulé', 'a_rebooker'
]));
