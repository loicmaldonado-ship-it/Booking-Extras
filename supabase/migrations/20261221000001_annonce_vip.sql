-- Annonce VIP (21/12/2026, demande de Loïc).
--
-- Une annonce VIP est ouverte (son lien fonctionne, on peut postuler), mais elle n'apparaît nulle part dans les
-- listes publiques (accueil, page de connexion et espace candidat·es) : il faut avoir reçu le lien. Pratique pour les
-- proches de l'équipe. Indépendant de « masquée » (en_ligne = false), qui ferme le lien.
alter table public.annonces add column if not exists vip boolean not null default false;
