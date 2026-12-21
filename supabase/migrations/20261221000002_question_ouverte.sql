-- Questions ouvertes (21/12/2026, demande de Loïc : « De la part de qui venez-vous ? »).
--
-- Une question d'annonce peut demander une réponse écrite au lieu de Oui / Non. La réponse écrite est rangée dans
-- candidature_reponses.precision_texte (300 caractères au plus, comme la précision) avec reponse = null.
alter table public.annonce_questions add column if not exists ouverte boolean not null default false;
alter table public.question_templates add column if not exists ouverte boolean not null default false;

alter table public.candidature_reponses alter column reponse drop not null;
alter table public.candidature_reponses drop constraint if exists candidature_reponses_reponse_ou_texte;
alter table public.candidature_reponses
  add constraint candidature_reponses_reponse_ou_texte check (reponse is not null or precision_texte is not null);
