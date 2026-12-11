-- Lien costume (11/12/2026, demande de Loïc) : un seul lien pour l'équipe costume, sur une page à trois onglets —
-- trombis et fiches mensuration, propositions de tenues, essayages. Un nouveau type de lien, avec son propre jeton :
-- le couper ferme les trois volets d'un coup, sans toucher aux liens Documents, Essayages ou Tenues donnés à d'autres.
-- Ses réglages (contacts, âge, ville, autres dates, notes, commentaires par profil) sont ceux des liens Documents et
-- Essayages, sur sa propre ligne.

alter table public.partage_liens drop constraint if exists partage_liens_type_check;
alter table public.partage_liens add constraint partage_liens_type_check
  check (type in ('documents', 'essayages', 'casting', 'tenues', 'costume'));

-- Suivi (qui a ouvert, commentaires) rattaché au lien costume lui-même.
alter table public.partage_visites drop constraint if exists partage_visites_lien_type_check;
alter table public.partage_visites add constraint partage_visites_lien_type_check
  check (lien_type in ('validation', 'casting', 'documents', 'essayages', 'journee', 'tenues', 'costume'));
alter table public.partage_commentaires drop constraint if exists partage_commentaires_lien_type_check;
alter table public.partage_commentaires add constraint partage_commentaires_lien_type_check
  check (lien_type in ('validation', 'casting', 'documents', 'essayages', 'journee', 'tenues', 'costume'));
