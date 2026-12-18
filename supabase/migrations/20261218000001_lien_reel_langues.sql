-- Lien réal du casting : les langues parlées des profils peuvent être montrées
-- (demande de Loïc, 18/12/2026). Décoché par défaut : les liens déjà envoyés
-- ne changent pas tant que l'équipe ne coche pas la case.
alter table public.partage_liens
  add column if not exists reel_afficher_langues boolean not null default false;
