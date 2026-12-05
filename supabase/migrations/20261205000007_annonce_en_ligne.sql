-- Annonce en ligne / masquée (05/12/2026).
--
-- Une annonce masquée n'apparaît nulle part côté public (accueil, espace candidat·es) et son lien affiche « pas
-- encore en ligne » : l'équipe la prépare (profils, questions, dates, moodboard) sans que des candidatures arrivent
-- trop tôt. Les annonces existantes restent en ligne ; les nouvelles sont créées masquées (voir createAnnonce).
alter table public.annonces add column if not exists en_ligne boolean not null default true;
