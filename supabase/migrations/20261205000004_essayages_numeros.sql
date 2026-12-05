-- Essayages : numéros de costume fiables + lieu qui suit le lieu calibré du projet.
--
-- 1) Numéro de costume. Avant, l'application lisait le plus grand numéro puis écrivait le suivant : deux essayages
--    passés à « fait » en même temps pouvaient recevoir le même numéro, et un genre « Autre » ou non renseigné n'en
--    recevait jamais. La base l'attribue maintenant elle-même, sous verrou par projet :
--      - une personne garde le même numéro sur tous ses essayages du projet ;
--      - H = Homme, F = Femme, N = Non-binaire, A = Autre ou non renseigné ;
--      - les numéros saisis à la main qui ne suivent pas ce format sont ignorés du comptage.
create or replace function public.attribuer_numero_costume(p_essayage_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_projet uuid;
  v_figurant uuid;
  v_numero text;
  v_genre text;
  v_prefixe text;
  v_max int;
begin
  select e.projet_id, e.figurant_id, e.numero_costume
    into v_projet, v_figurant, v_numero
    from public.essayages e where e.id = p_essayage_id;
  if v_projet is null then return null; end if;
  if v_numero is not null then return v_numero; end if;

  perform pg_advisory_xact_lock(hashtextextended('numero_costume:' || v_projet::text, 0));

  -- Relu sous verrou : un autre clic a pu l'attribuer entre-temps.
  select e.numero_costume into v_numero from public.essayages e where e.id = p_essayage_id;
  if v_numero is not null then return v_numero; end if;

  select e.numero_costume into v_numero
    from public.essayages e
   where e.projet_id = v_projet and e.figurant_id = v_figurant and e.numero_costume is not null
   order by e.created_at
   limit 1;

  if v_numero is null then
    select f.genre into v_genre from public.figurants f where f.id = v_figurant;
    v_prefixe := case v_genre when 'Homme' then 'H' when 'Femme' then 'F' when 'Non-binaire' then 'N' else 'A' end;
    select coalesce(max(substring(e.numero_costume from 2)::int), 0) into v_max
      from public.essayages e
     where e.projet_id = v_projet and e.numero_costume ~ ('^' || v_prefixe || '[0-9]{1,6}$');
    v_numero := v_prefixe || lpad((v_max + 1)::text, 2, '0');
  end if;

  update public.essayages set numero_costume = v_numero where id = p_essayage_id;
  return v_numero;
end;
$fn$;
revoke all on function public.attribuer_numero_costume(uuid) from public, anon, authenticated;
grant execute on function public.attribuer_numero_costume(uuid) to service_role;

-- 2) Lieu. Chaque essayage recopiait le lieu calibré du projet au moment de l'ajout : recalibrer le lieu ensuite ne
--    changeait rien pour les personnes déjà ajoutées. Désormais un essayage sans lieu suit le lieu du projet, et un
--    lieu renseigné est une exception pour cette personne. On vide donc les copies identiques au lieu du projet.
update public.essayages e
   set lieu = null, adresse = null
  from public.essayage_lieux l
 where l.projet_id = e.projet_id
   and e.lieu is not distinct from l.nom
   and (e.adresse is null or e.adresse is not distinct from l.adresse);
