-- Casting présentiel : suivi comme au Casting et dans Bookings (08/12/2026, demande de Loïc).
--
-- convocation_envoyee_le : date du dernier envoi de la convocation (reste affiché sur la carte).
-- reponse_recue_le       : la personne (ou son agent) a répondu ; coché à la main, ou par le lien « 👍 Bien reçu »
--                          ajouté à la convocation.
-- reponse_token          : jeton de ce lien (page publique /recu/presentiel/<jeton>, sans compte).

alter table public.casting_presentiel_entries
  add column if not exists convocation_envoyee_le timestamptz,
  add column if not exists reponse_recue_le timestamptz,
  add column if not exists reponse_token uuid not null default gen_random_uuid();

create unique index if not exists casting_presentiel_entries_reponse_token_key
  on public.casting_presentiel_entries (reponse_token);
