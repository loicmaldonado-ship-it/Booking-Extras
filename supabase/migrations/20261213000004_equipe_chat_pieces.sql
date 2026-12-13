-- Chat d'équipe : messages vocaux et images ou GIFs (13/12/2026, demande de Loïc : « déposer des vocaux »,
-- « envoyer des gifs »).
--
-- Un message peut porter UNE pièce : un vocal (enregistré dans le navigateur) ou une image (GIF, PNG, JPEG, WebP).
-- Le fichier vit dans un espace de stockage privé ; il n'est lu que par une adresse signée, délivrée par le serveur
-- après vérification de l'accès au fil (src/app/api/equipe/piece/[id]).

alter table public.equipe_messages
  add column piece_chemin text check (piece_chemin is null or char_length(piece_chemin) between 10 and 200),
  add column piece_genre text check (piece_genre in ('vocal', 'image')),
  -- Durée d'un vocal, en secondes (affichée à côté du lecteur). 2 minutes au plus côté site.
  add column piece_duree_s integer check (piece_duree_s between 1 and 600),
  add constraint equipe_messages_piece_complete check ((piece_chemin is null) = (piece_genre is null));

-- Un message qui porte une pièce peut ne rien dire d'autre ; sans pièce, il faut toujours un texte.
alter table public.equipe_messages drop constraint equipe_messages_texte_check;
alter table public.equipe_messages
  add constraint equipe_messages_texte_check
  check (char_length(texte) <= 2000 and (piece_chemin is not null or char_length(btrim(texte)) >= 1));

-- Espace privé : 10 Mo par fichier, sons et images seulement. Écriture par adresse d'envoi signée préparée par le
-- serveur, lecture par adresse signée. Aucune règle d'accès directe.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'equipe-pieces', 'equipe-pieces', false, 10485760,
  array['audio/mp4', 'audio/webm', 'audio/ogg', 'audio/mpeg', 'image/gif', 'image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do nothing;

notify pgrst, 'reload schema';
