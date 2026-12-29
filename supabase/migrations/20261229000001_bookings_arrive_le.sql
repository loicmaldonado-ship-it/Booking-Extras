-- Pointage le jour J (29/12/2026) : l'heure où la personne est arrivée sur le plateau, cochée par l'équipe depuis
-- l'onglet « ✅ Pointage » de la journée. null = pas encore pointée. Aucune donnée existante n'est touchée.
alter table public.bookings add column if not exists arrive_le timestamptz;
