-- Vitesse (09/12/2026, demande de Loïc « améliorer la vitesse du site ») : les règles d'accès (RLS) appelaient
-- has_projet_access(), is_owner(), voit_base_profils()… pour CHAQUE ligne lue, et chacune revérifie la session
-- dans auth.sessions. Lire la liste des 2 100 profils prenait 0,8 à 3,3 s en prod (pg_stat_statements).
--
-- Mêmes règles, même résultat : ce qui ne dépend pas de la ligne est mis dans une sous-requête « (SELECT …) »,
-- que Postgres calcule une seule fois par requête. has_projet_access(x) devient
--   (SELECT is_owner()) OR x = ANY ((SELECT projets_accessibles()))
-- projets_accessibles() = les projets dont on est propriétaire ou membre, vide sans session d'équipe active
-- (exactement la définition de has_projet_access, qui reste en place pour les fonctions qui l'utilisent).
-- Règles générées depuis pg_policies (identiques en local et en prod le 09/12), seuls ces appels changent.

create or replace function public.projets_accessibles()
returns uuid[] language sql stable security definer set search_path = '' as $fn$
  select case when public.staff_session_is_current() then coalesce((
    select array_agg(x.id) from (
      select p.id from public.projets p where p.owner_id = auth.uid()
      union
      select m.projet_id from public.projet_membres m where m.profile_id = auth.uid()
    ) x
  ), '{}'::uuid[]) else '{}'::uuid[] end;
$fn$;
revoke all on function public.projets_accessibles() from public, anon;
grant execute on function public.projets_accessibles() to authenticated;

alter policy "scoped by projet" on public."annonce_dates"
  using ((EXISTS ( SELECT 1
   FROM annonces
  WHERE ((annonces.id = annonce_dates.annonce_id) AND ((SELECT public.is_owner()) OR COALESCE(annonces.projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false))))))
  with check ((EXISTS ( SELECT 1
   FROM annonces
  WHERE ((annonces.id = annonce_dates.annonce_id) AND ((SELECT public.is_owner()) OR COALESCE(annonces.projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false))))));

alter policy "scoped by projet" on public."annonce_photos"
  using ((EXISTS ( SELECT 1
   FROM annonces
  WHERE ((annonces.id = annonce_photos.annonce_id) AND ((SELECT public.is_owner()) OR COALESCE(annonces.projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false))))))
  with check ((EXISTS ( SELECT 1
   FROM annonces
  WHERE ((annonces.id = annonce_photos.annonce_id) AND ((SELECT public.is_owner()) OR COALESCE(annonces.projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false))))));

alter policy "scoped by projet" on public."annonce_profils"
  using ((EXISTS ( SELECT 1
   FROM annonces
  WHERE ((annonces.id = annonce_profils.annonce_id) AND ((SELECT public.is_owner()) OR COALESCE(annonces.projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false))))))
  with check ((EXISTS ( SELECT 1
   FROM annonces
  WHERE ((annonces.id = annonce_profils.annonce_id) AND ((SELECT public.is_owner()) OR COALESCE(annonces.projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false))))));

alter policy "scoped by projet" on public."annonce_questions"
  using ((EXISTS ( SELECT 1
   FROM annonces
  WHERE ((annonces.id = annonce_questions.annonce_id) AND ((SELECT public.is_owner()) OR COALESCE(annonces.projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false))))))
  with check ((EXISTS ( SELECT 1
   FROM annonces
  WHERE ((annonces.id = annonce_questions.annonce_id) AND ((SELECT public.is_owner()) OR COALESCE(annonces.projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false))))));

alter policy "scoped by projet" on public."annonces"
  using (((SELECT public.is_owner()) OR COALESCE(projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false)))
  with check (((SELECT public.is_owner()) OR COALESCE(projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false)));

alter policy "scoped by projet" on public."bookings"
  using (((SELECT public.is_owner()) OR COALESCE(projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false)))
  with check (((SELECT public.is_owner()) OR COALESCE(projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false)));

alter policy "scoped by projet" on public."candidature_disponibilites"
  using ((EXISTS ( SELECT 1
   FROM (candidatures
     JOIN annonces ON ((annonces.id = candidatures.annonce_id)))
  WHERE ((candidatures.id = candidature_disponibilites.candidature_id) AND ((SELECT public.is_owner()) OR COALESCE(annonces.projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false))))))
  with check ((EXISTS ( SELECT 1
   FROM (candidatures
     JOIN annonces ON ((annonces.id = candidatures.annonce_id)))
  WHERE ((candidatures.id = candidature_disponibilites.candidature_id) AND ((SELECT public.is_owner()) OR COALESCE(annonces.projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false))))));

alter policy "scoped by projet" on public."candidature_etiquette_liens"
  using ((EXISTS ( SELECT 1
   FROM ((candidature_etiquettes e
     JOIN candidatures c ON ((c.id = candidature_etiquette_liens.candidature_id)))
     JOIN annonces a ON ((a.id = c.annonce_id)))
  WHERE ((e.id = candidature_etiquette_liens.etiquette_id) AND (e.projet_id = a.projet_id) AND ((SELECT public.is_owner()) OR COALESCE(e.projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false))))))
  with check ((EXISTS ( SELECT 1
   FROM ((candidature_etiquettes e
     JOIN candidatures c ON ((c.id = candidature_etiquette_liens.candidature_id)))
     JOIN annonces a ON ((a.id = c.annonce_id)))
  WHERE ((e.id = candidature_etiquette_liens.etiquette_id) AND (e.projet_id = a.projet_id) AND ((SELECT public.is_owner()) OR COALESCE(e.projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false))))));

alter policy "scoped by projet" on public."candidature_etiquettes"
  using (((SELECT public.is_owner()) OR COALESCE(projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false)))
  with check (((SELECT public.is_owner()) OR COALESCE(projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false)));

alter policy "scoped by projet" on public."candidature_jours"
  using ((EXISTS ( SELECT 1
   FROM (candidatures
     JOIN annonces ON ((annonces.id = candidatures.annonce_id)))
  WHERE ((candidatures.id = candidature_jours.candidature_id) AND ((SELECT public.is_owner()) OR COALESCE(annonces.projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false))))))
  with check ((EXISTS ( SELECT 1
   FROM (candidatures
     JOIN annonces ON ((annonces.id = candidatures.annonce_id)))
  WHERE ((candidatures.id = candidature_jours.candidature_id) AND ((SELECT public.is_owner()) OR COALESCE(annonces.projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false))))));

alter policy "scoped by projet" on public."candidature_partenaires"
  using ((EXISTS ( SELECT 1
   FROM (candidatures
     JOIN annonces ON ((annonces.id = candidatures.annonce_id)))
  WHERE ((candidatures.id = candidature_partenaires.candidature_id) AND ((SELECT public.is_owner()) OR COALESCE(annonces.projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false))))))
  with check ((EXISTS ( SELECT 1
   FROM (candidatures
     JOIN annonces ON ((annonces.id = candidatures.annonce_id)))
  WHERE ((candidatures.id = candidature_partenaires.candidature_id) AND ((SELECT public.is_owner()) OR COALESCE(annonces.projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false))))));

alter policy "scoped by projet" on public."candidature_profils"
  using ((EXISTS ( SELECT 1
   FROM (candidatures
     JOIN annonces ON ((annonces.id = candidatures.annonce_id)))
  WHERE ((candidatures.id = candidature_profils.candidature_id) AND ((SELECT public.is_owner()) OR COALESCE(annonces.projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false))))))
  with check ((EXISTS ( SELECT 1
   FROM (candidatures
     JOIN annonces ON ((annonces.id = candidatures.annonce_id)))
  WHERE ((candidatures.id = candidature_profils.candidature_id) AND ((SELECT public.is_owner()) OR COALESCE(annonces.projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false))))));

alter policy "scoped by projet" on public."candidature_reponses"
  using ((EXISTS ( SELECT 1
   FROM (candidatures
     JOIN annonces ON ((annonces.id = candidatures.annonce_id)))
  WHERE ((candidatures.id = candidature_reponses.candidature_id) AND ((SELECT public.is_owner()) OR COALESCE(annonces.projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false))))))
  with check ((EXISTS ( SELECT 1
   FROM (candidatures
     JOIN annonces ON ((annonces.id = candidatures.annonce_id)))
  WHERE ((candidatures.id = candidature_reponses.candidature_id) AND ((SELECT public.is_owner()) OR COALESCE(annonces.projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false))))));

alter policy "scoped by projet" on public."candidatures"
  using ((EXISTS ( SELECT 1
   FROM annonces
  WHERE ((annonces.id = candidatures.annonce_id) AND ((SELECT public.is_owner()) OR COALESCE(annonces.projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false))))))
  with check ((EXISTS ( SELECT 1
   FROM annonces
  WHERE ((annonces.id = candidatures.annonce_id) AND ((SELECT public.is_owner()) OR COALESCE(annonces.projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false))))));

alter policy "scoped by projet" on public."casting_entries"
  using (((SELECT public.is_owner()) OR COALESCE(projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false)))
  with check (((SELECT public.is_owner()) OR COALESCE(projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false)));

alter policy "scoped by audition project" on public."casting_presentiel_creneaux"
  using ((EXISTS ( SELECT 1
   FROM casting_presentiel_journees j
  WHERE ((j.id = casting_presentiel_creneaux.journee_id) AND ((SELECT public.is_owner()) OR COALESCE(j.projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false))))))
  with check ((EXISTS ( SELECT 1
   FROM casting_presentiel_journees j
  WHERE ((j.id = casting_presentiel_creneaux.journee_id) AND ((SELECT public.is_owner()) OR COALESCE(j.projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false))))));

alter policy "scoped by entry project and appointment" on public."casting_presentiel_entries"
  using ((((SELECT public.is_owner()) OR COALESCE(projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false)) AND (EXISTS ( SELECT 1
   FROM casting_presentiel_journees j
  WHERE ((j.id = casting_presentiel_entries.journee_id) AND (j.projet_id = casting_presentiel_entries.projet_id))))))
  with check ((((SELECT public.is_owner()) OR COALESCE(projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false)) AND (EXISTS ( SELECT 1
   FROM casting_presentiel_journees j
  WHERE ((j.id = casting_presentiel_entries.journee_id) AND (j.projet_id = casting_presentiel_entries.projet_id)))) AND ((creneau_id IS NULL) OR (EXISTS ( SELECT 1
   FROM casting_presentiel_creneaux c
  WHERE ((c.id = casting_presentiel_entries.creneau_id) AND (c.journee_id = casting_presentiel_entries.journee_id)))))));

alter policy "scoped by projet" on public."casting_presentiel_journees"
  using (((SELECT public.is_owner()) OR COALESCE(projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false)))
  with check (((SELECT public.is_owner()) OR COALESCE(projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false)));

alter policy "scoped by projet" on public."casting_roles"
  using (((SELECT public.is_owner()) OR COALESCE(projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false)))
  with check (((SELECT public.is_owner()) OR COALESCE(projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false)));

alter policy "scoped by projet" on public."casting_upload_events"
  using (((SELECT public.is_owner()) OR COALESCE(projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false)))
  with check (((SELECT public.is_owner()) OR COALESCE(projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false)));

alter policy "scoped by projet" on public."essayage_journees"
  using (((SELECT public.is_owner()) OR COALESCE(projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false)))
  with check (((SELECT public.is_owner()) OR COALESCE(projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false)));

alter policy "scoped by projet" on public."essayages"
  using (((SELECT public.is_owner()) OR COALESCE(projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false)))
  with check (((SELECT public.is_owner()) OR COALESCE(projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false)));

alter policy "figurant photos scoped read" on public."figurant_photos"
  using (((EXISTS ( SELECT 1
   FROM figurants f
  WHERE (f.id = figurant_photos.figurant_id))) AND ((projet_id IS NULL) OR ((SELECT public.is_owner()) OR COALESCE(projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false)))));

alter policy "figurants read scope" on public."figurants"
  using (((EXISTS ( SELECT 1
   FROM profiles p
  WHERE (p.id = (SELECT auth.uid())))) AND ((SELECT public.is_owner()) OR (est_comedien AND (comedien_pool_id = COALESCE(( SELECT p.comedien_pool_id
   FROM profiles p
  WHERE (p.id = (SELECT auth.uid()))), (SELECT auth.uid())))) OR ((NOT est_comedien) AND ((acces_compte AND (SELECT public.voit_base_profils()) AND ((equipes_comedien IS NULL) OR ((SELECT public.equipe_session()) = ANY (equipes_comedien)))) OR ((temporaire_projet_id IS NOT NULL) AND ((SELECT public.is_owner()) OR COALESCE(temporaire_projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false))) OR (EXISTS ( SELECT 1
   FROM bookings b
  WHERE ((b.figurant_id = figurants.id) AND ((SELECT public.is_owner()) OR COALESCE(b.projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false))))) OR (EXISTS ( SELECT 1
   FROM casting_entries c
  WHERE ((c.figurant_id = figurants.id) AND ((SELECT public.is_owner()) OR COALESCE(c.projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false))))) OR (EXISTS ( SELECT 1
   FROM essayages e
  WHERE ((e.figurant_id = figurants.id) AND ((SELECT public.is_owner()) OR COALESCE(e.projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false))))) OR (EXISTS ( SELECT 1
   FROM (candidatures ca
     JOIN annonces a ON ((a.id = ca.annonce_id)))
  WHERE ((ca.figurant_id = figurants.id) AND ((SELECT public.is_owner()) OR COALESCE(a.projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false))))) OR (EXISTS ( SELECT 1
   FROM ((candidature_partenaires cp
     JOIN candidatures ca ON ((ca.id = cp.candidature_id)))
     JOIN annonces a ON ((a.id = ca.annonce_id)))
  WHERE ((cp.figurant_id = figurants.id) AND ((SELECT public.is_owner()) OR COALESCE(a.projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false))))))))));

alter policy "scoped by projet" on public."journee_besoins"
  using ((EXISTS ( SELECT 1
   FROM journees
  WHERE ((journees.id = journee_besoins.journee_id) AND ((SELECT public.is_owner()) OR COALESCE(journees.projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false))))))
  with check ((EXISTS ( SELECT 1
   FROM journees
  WHERE ((journees.id = journee_besoins.journee_id) AND ((SELECT public.is_owner()) OR COALESCE(journees.projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false))))));

alter policy "scoped by projet" on public."journees"
  using (((SELECT public.is_owner()) OR COALESCE(projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false)))
  with check (((SELECT public.is_owner()) OR COALESCE(projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false)));

alter policy "scoped by projet" on public."partage_journee_liens"
  using (((SELECT public.is_owner()) OR COALESCE(projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false)))
  with check (((SELECT public.is_owner()) OR COALESCE(projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false)));

alter policy "scoped by projet" on public."partage_liens"
  using (((SELECT public.is_owner()) OR COALESCE(projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false)))
  with check (((SELECT public.is_owner()) OR COALESCE(projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false)));

alter policy "owner deletes" on public."profiles"
  using ((SELECT public.is_owner()));

alter policy "update self or owner" on public."profiles"
  using (((id = (SELECT auth.uid())) OR (SELECT public.is_owner())))
  with check (((id = (SELECT auth.uid())) OR (SELECT public.is_owner())));

alter policy "projet owner invites" on public."projet_membres"
  with check (((SELECT public.is_owner()) OR (EXISTS ( SELECT 1
   FROM projets
  WHERE ((projets.id = projet_membres.projet_id) AND (projets.owner_id = (SELECT auth.uid())))))));

alter policy "projet owner revokes" on public."projet_membres"
  using (((SELECT public.is_owner()) OR (EXISTS ( SELECT 1
   FROM projets
  WHERE ((projets.id = projet_membres.projet_id) AND (projets.owner_id = (SELECT auth.uid())))))));

alter policy "select own or accessible project" on public."projet_membres"
  using (((profile_id = ( SELECT auth.uid() AS uid)) OR ((SELECT public.is_owner()) OR COALESCE(projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false))));

alter policy "chef writes" on public."projets"
  with check (((SELECT public.is_owner()) OR ((SELECT public.is_chef()) AND (owner_id = (SELECT auth.uid())))));

alter policy "owner deletes" on public."projets"
  using (((SELECT public.is_owner()) OR (owner_id = (SELECT auth.uid()))));

alter policy "owner updates" on public."projets"
  using (((SELECT public.is_owner()) OR (owner_id = (SELECT auth.uid()))))
  with check (((SELECT public.is_owner()) OR (owner_id = (SELECT auth.uid()))));

alter policy "select scoped" on public."projets"
  using (((SELECT public.is_owner()) OR COALESCE(id = ANY ((SELECT public.projets_accessibles())::uuid[]), false)));

alter policy "scoped by projet" on public."reserve_profils"
  using ((((SELECT public.is_owner()) OR COALESCE(projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false)) AND ((candidature_id IS NULL) OR (EXISTS ( SELECT 1
   FROM (candidatures c
     JOIN annonces a ON ((a.id = c.annonce_id)))
  WHERE ((c.id = reserve_profils.candidature_id) AND (c.figurant_id = reserve_profils.figurant_id) AND (a.projet_id = reserve_profils.projet_id)))))))
  with check ((((SELECT public.is_owner()) OR COALESCE(projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false)) AND ((candidature_id IS NULL) OR (EXISTS ( SELECT 1
   FROM (candidatures c
     JOIN annonces a ON ((a.id = c.annonce_id)))
  WHERE ((c.id = reserve_profils.candidature_id) AND (c.figurant_id = reserve_profils.figurant_id) AND (a.projet_id = reserve_profils.projet_id)))))));

alter policy "scoped by projet" on public."tenue_demandes"
  using (((SELECT public.is_owner()) OR COALESCE(projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false)))
  with check (((SELECT public.is_owner()) OR COALESCE(projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false)));

alter policy "scoped by projet" on public."tenue_messages"
  using (((SELECT public.is_owner()) OR COALESCE(projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false)))
  with check (((SELECT public.is_owner()) OR COALESCE(projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false)));

alter policy "scoped by projet" on public."tenue_moodboard"
  using (((SELECT public.is_owner()) OR COALESCE(projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false)))
  with check (((SELECT public.is_owner()) OR COALESCE(projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false)));

alter policy "scoped by projet" on public."tenue_photos"
  using (((SELECT public.is_owner()) OR COALESCE(projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false)))
  with check (((SELECT public.is_owner()) OR COALESCE(projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false)));

