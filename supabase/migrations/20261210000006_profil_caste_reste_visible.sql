-- Un profil casté dans un rôle reste visible des autres équipes (10/12/2026, décision de Loïc).
--
-- Depuis le 07/12 (20261207000003), une fiche avec compte qu'une équipe mettait dans un « cachet rôle » devenait
-- privée à cette équipe : elle disparaissait de la base commune des autres. Conséquence : caster quelqu'un le
-- retirait de la figuration des autres équipes. Loïc : « s'il est figurant au départ il peut rester visible ».
--
-- Ce qui change : `equipes_comedien` ne cache plus rien. La colonne reste, elle dit seulement quelles équipes
-- ont casté la personne dans un rôle (leur onglet Comédien·nes, leur badge, l'agent affiché sur la fiche).
-- Ce qui ne change pas : les fiches comédien·nes sans compte (`est_comedien`) restent dans la base privée de leur
-- équipe ; le casting, ses photos et ses vidéos restent liés au projet.

-- Lecture de la base commune : toute fiche avec compte, castée ou non par une autre équipe.
alter policy "figurants read scope" on public."figurants"
  using (((EXISTS ( SELECT 1
   FROM profiles p
  WHERE (p.id = (SELECT auth.uid())))) AND ((SELECT public.is_owner()) OR (est_comedien AND (comedien_pool_id = COALESCE(( SELECT p.comedien_pool_id
   FROM profiles p
  WHERE (p.id = (SELECT auth.uid()))), (SELECT auth.uid())))) OR ((NOT est_comedien) AND ((acces_compte AND (SELECT public.voit_base_profils())) OR ((temporaire_projet_id IS NOT NULL) AND ((SELECT public.is_owner()) OR COALESCE(temporaire_projet_id = ANY ((SELECT public.projets_accessibles())::uuid[]), false))) OR (EXISTS ( SELECT 1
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

-- Listes de choix (noms seuls) et rattachement à un projet : idem.
create or replace function public.figurant_choisissable(fid uuid)
returns boolean language sql stable security definer set search_path = '' as $fn$
  select public.staff_session_is_current()
    and exists (select 1 from public.profiles p where p.id = auth.uid())
    and exists (select 1 from public.figurants f where f.id = fid and f.acces_compte and not f.est_comedien);
$fn$;

create or replace function public.figurants_choix(p_ids uuid[] default null)
returns table (id uuid, prenom text, nom text, date_naissance date)
language sql stable security definer set search_path = '' as $fn$
  select f.id, f.prenom, f.nom,
         case when f.date_naissance > current_date - interval '18 years' then f.date_naissance end
  from public.figurants f
  where public.staff_session_is_current()
    and exists (select 1 from public.profiles p where p.id = auth.uid())
    and f.acces_compte and not f.est_comedien
    and (p_ids is null or f.id = any (p_ids))
  order by f.nom, f.prenom;
$fn$;

-- Garde-fou des doublons : la fiche avec compte est maintenant visible de toutes les équipes, donc plus aucune
-- équipe n'a de raison de créer une fiche comédien·ne en double avec le même email.
create or replace function public.refuser_fiche_comedien_doublon()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and new.email is not distinct from old.email and new.est_comedien is not distinct from old.est_comedien then
    return new;
  end if;
  if new.est_comedien and new.email is not null and btrim(new.email) <> '' and exists (
    select 1 from public.figurants f
    where f.id <> new.id and f.acces_compte and not f.est_comedien and lower(f.email) = lower(btrim(new.email))
  ) then
    raise exception 'Cette personne a déjà une fiche avec compte : ferme et rouvre l''appli, puis recommence.'
      using errcode = 'P0001', hint = 'fiche_avec_compte';
  end if;
  return new;
end;
$$;
