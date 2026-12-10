-- Image du projet (10/12/2026, demande de Loïc) : affichée sur la carte du projet (page Projets, choix du projet).
-- Interne à l'équipe : distincte de la photo des annonces publiques et du logo des documents, qui servent de repli
-- quand elle est vide. Fichier rangé dans le bucket public « annonce-medias », sous projet/<id>/image-….
alter table public.projets add column if not exists image_storage_path text;
