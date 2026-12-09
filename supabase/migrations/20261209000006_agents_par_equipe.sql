-- Répertoire des agents par équipe (09/12/2026, Loïc : « c'est notre répertoire à nous, pas partagé avec des nouveaux
-- qui utiliseraient le site par la suite »). Chaque agent appartient à une équipe (même clé que les modèles de
-- messages : comedien_pool_id de la cheffe, sinon son id). Les agents existants reviennent à l'équipe du premier
-- compte propriétaire (Loïc).
alter table public.agents add column if not exists equipe_id uuid references public.profiles (id) on delete cascade;

update public.agents
set equipe_id = (select coalesce(p.comedien_pool_id, p.id) from public.profiles p where p.is_owner order by p.created_at limit 1)
where equipe_id is null;

alter table public.agents alter column equipe_id set not null;
create index if not exists agents_equipe_nom_idx on public.agents (equipe_id, lower(nom));
create index if not exists agents_equipe_email_idx on public.agents (equipe_id, lower(email));

-- Plus d'accès direct depuis le navigateur : tout passe par le serveur, qui filtre sur l'équipe de la personne.
drop policy if exists "authenticated full access" on public.agents;
revoke all on public.agents from anon, authenticated;
grant all on public.agents to service_role;
