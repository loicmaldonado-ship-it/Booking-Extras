-- Figurant·e ET comédien·ne (07/12/2026, demande de Loïc).
--
-- Envoyer un profil de candidature vers un rôle « cachet rôle » créait une deuxième fiche comédien·ne (sans compte,
-- sans photos) dans la base privée de la cheffe. Désormais on garde sa vraie fiche (compte, photos, disponibilités)
-- et on la coche « aussi comédien·ne » : elle reste dans la base partagée des figurant·es (est_comedien reste faux,
-- donc aucune règle de visibilité ne change) et apparaît aussi dans l'onglet Comédien·nes.
alter table public.figurants add column if not exists aussi_comedien boolean not null default false;
