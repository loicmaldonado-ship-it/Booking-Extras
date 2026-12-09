-- Aptitudes des profils + réponses « précise » aux questions d'annonce (09/12/2026, demande de Loïc).

-- 1. Langues parlées, sports pratiqués, aptitudes particulières (permis, danse, instrument…), sur la fiche des
--    figurant·es comme des comédien·nes. Remplies par l'équipe (fiche) et par la personne (son espace, sa candidature).
alter table public.figurants
  add column if not exists langues text[] not null default '{}',
  add column if not exists sports text[] not null default '{}',
  add column if not exists aptitudes text[] not null default '{}';

-- Recherche dans la Base Profils (« parle wolof », « fait de l'équitation ») : figurants.langues @> '{Wolof}'.
create index if not exists figurants_langues_idx on public.figurants using gin (langues);
create index if not exists figurants_sports_idx on public.figurants using gin (sports);
create index if not exists figurants_aptitudes_idx on public.figurants using gin (aptitudes);

-- Effacement RGPD : ces listes sont vidées dès que l'effacement du profil commence (ou qu'il est anonymisé), quelle
-- que soit la fonction qui le fait (preparer_effacement_figurant, anonymisation pour inactivité…).
create or replace function public.vider_aptitudes_a_l_effacement()
returns trigger language plpgsql set search_path = '' as $fn$
begin
  if (new.anonymisation_en_cours_at is not null and old.anonymisation_en_cours_at is null)
     or (new.anonymise and not coalesce(old.anonymise, false)) then
    new.langues := '{}';
    new.sports := '{}';
    new.aptitudes := '{}';
  end if;
  return new;
end;
$fn$;
drop trigger if exists vider_aptitudes_a_l_effacement on public.figurants;
create trigger vider_aptitudes_a_l_effacement
  before update of anonymisation_en_cours_at, anonymise on public.figurants
  for each row execute function public.vider_aptitudes_a_l_effacement();

-- Valeurs déjà présentes dans la base, pour les menus de recherche de la Base Profils (avec le nombre de profils).
-- Réservée au serveur (la page Base Profils lit avec le client serveur et applique ses propres règles).
create or replace function public.valeurs_aptitudes()
returns jsonb
language sql stable security definer set search_path = '' as $fn$
  select jsonb_build_object(
    'langues', coalesce((select jsonb_agg(jsonb_build_array(v, n) order by v) from (
      select v, count(*) n from public.figurants f, unnest(f.langues) v where f.confirme group by v) x), '[]'::jsonb),
    'sports', coalesce((select jsonb_agg(jsonb_build_array(v, n) order by v) from (
      select v, count(*) n from public.figurants f, unnest(f.sports) v where f.confirme group by v) x), '[]'::jsonb),
    'aptitudes', coalesce((select jsonb_agg(jsonb_build_array(v, n) order by v) from (
      select v, count(*) n from public.figurants f, unnest(f.aptitudes) v where f.confirme group by v) x), '[]'::jsonb)
  );
$fn$;
revoke all on function public.valeurs_aptitudes() from public, anon, authenticated;
grant execute on function public.valeurs_aptitudes() to service_role;

-- 2. Questions d'annonce : « Oui » peut demander une précision (« Parles-tu une autre langue ? Oui → précise :
--    wolof »). La précision est obligatoire quand la personne répond oui.
alter table public.annonce_questions add column if not exists avec_precision boolean not null default false;
alter table public.question_templates add column if not exists avec_precision boolean not null default false;
alter table public.candidature_reponses add column if not exists precision_texte text;
alter table public.candidature_reponses drop constraint if exists candidature_reponses_precision_texte_check;
alter table public.candidature_reponses add constraint candidature_reponses_precision_texte_check
  check (precision_texte is null or char_length(precision_texte) <= 300);
