-- Pause automatique du relais de textos : quand Messages ne répond plus sur le Mac (3 envois de suite en échec),
-- le relais se met en pause, le dit au site (ces deux colonnes) et réessaie tout seul plus tard. Le panneau
-- « Équipe → Textos » affiche alors la raison et l'heure, au lieu de laisser les textos partir en erreur un par un.
alter table public.relais_textos add column if not exists pause_depuis timestamptz;
alter table public.relais_textos add column if not exists pause_raison text;
