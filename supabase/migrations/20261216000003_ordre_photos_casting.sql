-- Ordre des photos d'un profil dans un rôle (16/12/2026, demande de Loïc : « l'ordre des photos » dans la vue globale).
-- Ids des photos (figurant_photos) dans l'ordre voulu par l'équipe. Les photos absentes de la liste (ajoutées plus
-- tard) viennent après, dans l'ordre habituel. Vide = ordre habituel (photos du rôle, puis celles du profil).
alter table public.casting_entries
  add column if not exists ordre_photos uuid[] not null default '{}';
