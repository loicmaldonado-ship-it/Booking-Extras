-- Statut « Créneau proposé » (jaune vif, demande de Loïc 10/12/2026), dans tous les déroulants de statut :
-- Bookings, cartes du Casting, journées de présentiel.
-- Au passage, le Casting et le Présentiel acceptent enfin les 4 statuts ajoutés au Booking le 19/10
-- (Attente réponse booking, À rappeler, À annuler, À REBOOKER) : leurs déroulants les proposaient déjà, mais la base
-- les refusait.
alter table public.bookings drop constraint bookings_statut_check;
alter table public.bookings add constraint bookings_statut_check check (statut = any (array[
  'proposé', 'envoyé', 'creneau_propose', 'attente_reponse_booking', 'a_relancer', 'doit_rappeler', 'a_rappeler',
  'attente_validation', 'valide', 'confirmé', 'indisponible', 'a_annuler', 'annulé', 'a_rebooker'
]));

alter table public.casting_entries drop constraint casting_entries_statut_check;
alter table public.casting_entries add constraint casting_entries_statut_check check (statut = any (array[
  'proposé', 'envoyé', 'creneau_propose', 'attente_reponse_booking', 'a_relancer', 'doit_rappeler', 'a_rappeler',
  'attente_validation', 'valide', 'confirmé', 'indisponible', 'a_annuler', 'annulé', 'a_rebooker'
]));

alter table public.casting_presentiel_entries drop constraint casting_presentiel_entries_statut_check;
alter table public.casting_presentiel_entries add constraint casting_presentiel_entries_statut_check check (statut = any (array[
  'proposé', 'envoyé', 'creneau_propose', 'attente_reponse_booking', 'a_relancer', 'doit_rappeler', 'a_rappeler',
  'attente_validation', 'valide', 'confirmé', 'indisponible', 'a_annuler', 'annulé', 'a_rebooker'
]));
