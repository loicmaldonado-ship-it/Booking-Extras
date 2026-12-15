-- Pause déjeuner d'une journée de casting présentiel (16/12/2026, demande de Loïc : « que la pause déj apparaisse sur
-- le planning, on la met toujours à 13 h »). Réglée avec les créneaux ; aucun créneau n'est généré pendant la pause.
alter table public.casting_presentiel_journees
  add column if not exists pause_debut time,
  add column if not exists pause_fin time;

alter table public.casting_presentiel_journees
  drop constraint if exists casting_presentiel_journees_pause_coherente;
alter table public.casting_presentiel_journees
  add constraint casting_presentiel_journees_pause_coherente
  check ((pause_debut is null and pause_fin is null) or (pause_debut is not null and pause_fin is not null and pause_fin > pause_debut));

notify pgrst, 'reload schema';
