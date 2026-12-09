-- Vitesse, suite (09/12/2026) : ce qui reste lent après les règles d'accès (20261209000001).
--
-- 1. Disponibilités d'une annonce (page Candidatures). Mesuré en prod sur la plus grosse annonce (1340 candidatures,
--    75 jours) : 224 ms par appel, et la page l'appelait 3 fois (une fois par paquet de 1000 lignes, chaque appel
--    recalculant tout), en deux vagues successives ; 93 000 lignes triées sur disque. Maintenant : un seul appel qui
--    renvoie tout d'un bloc, avec un index qui contient déjà les jours disponibles de chaque candidature.
--
-- 2. Contrôle d'entrée de chaque page : session encore valable + fiche du compte en UNE requête au lieu de deux
--    (session_equipe), appelée par le contrôle d'entrée (src/middleware.ts) et par getCurrentProfile.
--
-- 3. Relève des mails (tâche de fond toutes les 5 minutes) et réponses non lues : index dédiés.

-- 1. Disponibilités ------------------------------------------------------------------------------------------------

-- Les jours où la personne est disponible, rangés par candidature : lus directement dans l'index, sans passer par la table.
create index if not exists candidature_disponibilites_dispo_idx
  on public.candidature_disponibilites (candidature_id, annonce_date_id) where disponible;

-- Tout d'un bloc : { "<candidature_id>": "1,2,5", ... } (positions, à partir de 1, des jours disponibles dans p_dates).
-- Une seule ligne, donc plus de découpage par 1000 ni de recalcul complet à chaque paquet. Même requête que
-- dispos_par_candidature (20261205000003, gardée pour le code encore en ligne au moment du déploiement) ; les jours en
-- texte plutôt qu'en tableau JSON (un tiers plus rapide à construire), et assez de mémoire pour trier sans le disque.
create or replace function public.dispos_annonce(p_annonce_id uuid, p_dates uuid[])
returns jsonb
language sql stable security definer set search_path = '' set work_mem = '16MB' as $fn$
  select coalesce(jsonb_object_agg(x.candidature_id, x.positions), '{}'::jsonb)
  from (
    select d.candidature_id, string_agg(t.rn::text, ',') as positions
    from public.candidature_disponibilites d
    join unnest(p_dates) with ordinality as t(id, rn) on t.id = d.annonce_date_id
    join public.candidatures c on c.id = d.candidature_id and c.annonce_id = p_annonce_id
    where d.disponible
    group by d.candidature_id
  ) x;
$fn$;
revoke all on function public.dispos_annonce(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.dispos_annonce(uuid, uuid[]) to service_role;

-- 2. Contrôle d'entrée de chaque page ------------------------------------------------------------------------------

-- Session de l'équipe encore valable (staff_session_is_current : session non révoquée, moins d'une heure sans
-- activité) + compte non suspendu + fiche du compte, en une requête. null = session finie (déconnexion) ; « id » null
-- = session valable mais pas de fiche (le contrôle d'entrée laisse passer, getCurrentProfile renvoie null, comme avant).
-- La vérification du jeton se fait côté site avec la clé publique du projet (getClaims) au lieu d'un appel au service
-- d'authentification : la session est de toute façon revérifiée ici, en base, à chaque page.
create or replace function public.session_equipe()
returns jsonb
language sql stable security definer set search_path = '' as $fn$
  select case when public.staff_session_is_current() then (
    select jsonb_build_object(
      'id', p.id,
      'email', u.email,
      'nom', p.nom,
      'prenom', p.prenom,
      'telephone', p.telephone,
      'role', p.role,
      'avatar_storage_path', p.avatar_storage_path,
      'last_seen_at', p.last_seen_at,
      'sections_autorisees', p.sections_autorisees,
      'is_owner', p.is_owner,
      'comedien_pool_id', p.comedien_pool_id,
      'acces_complet', p.acces_complet
    )
    from auth.users u
    left join public.profiles p on p.id = u.id
    where u.id = auth.uid()
      and u.deleted_at is null
      and (u.banned_until is null or u.banned_until <= now())
  ) end;
$fn$;
revoke all on function public.session_equipe() from public, anon;
grant execute on function public.session_equipe() to authenticated;

-- 3. Messages ------------------------------------------------------------------------------------------------------

-- Relève des mails : derniers messages envoyés par l'équipe, par projet.
create index if not exists figurant_messages_staff_projet_idx
  on public.figurant_messages (projet_id, created_at desc) where sender = 'staff';

-- Réponses de figurants pas encore effacées (encadré des réponses dans Bookings).
create index if not exists figurant_messages_reponses_non_vues_idx
  on public.figurant_messages (created_at desc) where sender = 'figurant' and reviewed_at is null;
