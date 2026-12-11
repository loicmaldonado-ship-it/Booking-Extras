-- Réglages des liens Documents et Essayages (11/12/2026, demande de Loïc) : comme pour le lien réal, l'équipe choisit
-- ce que le lien montre (contacts, âge, ville, autres dates, notes) et si les visiteurs peuvent commenter un profil.
-- Valeurs par défaut = ce que ces liens montraient déjà : rien ne change sur un lien existant tant qu'on n'y touche pas.
alter table public.partage_liens
  add column if not exists doc_afficher_contacts boolean not null default true,
  add column if not exists doc_afficher_age boolean not null default true,
  add column if not exists doc_afficher_ville boolean not null default true,
  add column if not exists doc_afficher_autres_dates boolean not null default true,
  add column if not exists doc_afficher_notes boolean not null default true,
  add column if not exists doc_commentaires_profil boolean not null default true;

-- Les commentaires d'un profil sur un lien se lisent par lien puis par profil.
create index if not exists partage_commentaires_lien_figurant_idx
  on public.partage_commentaires (lien_type, lien_id, figurant_id)
  where figurant_id is not null;
