-- Audit de sécurité du 29/11/2026 : le déclencheur handle_new_auth_user créait un profil « assistant » pour
-- TOUT compte Supabase Auth. Or l'inscription publique de Supabase (/auth/v1/signup) était ouverte : n'importe
-- qui pouvait créer un compte, obtenir ce profil, puis lire par l'API les fiches des candidat·es (figurants).
--
-- L'inscription publique est maintenant fermée dans le tableau de bord Supabase (réglage, pas du code). Cette
-- migration est la deuxième protection : même si ce réglage était rouvert par erreur, un compte qui s'inscrit
-- seul n'obtient plus de profil, donc aucun droit (toutes les règles d'accès exigent une ligne dans profiles).
--
-- Un profil équipe est créé automatiquement seulement dans trois cas :
--   1. invitation par l'admin (inviteUserByEmail renseigne invited_at) : le seul chemin utilisé par le site.
--      GoTrue crée le compte PUIS renseigne invited_at (quelques millisecondes plus tard) : d'où le second
--      déclencheur ci-dessous, sur la mise à jour de invited_at ;
--   2. toute première installation (aucun profil encore) : le premier compte devient chef (bootstrap) ;
--   3. insertion directe en SQL (seed, tests, SQL Editor) : session_user n'est alors pas supabase_auth_admin,
--      c'est un opérateur déjà privilégié, pas un visiteur du site.
-- Un compte créé par l'API publique (/signup) passe par supabase_auth_admin, sans invited_at : pas de profil.

create or replace function public.handle_new_auth_user()
returns trigger as $$
begin
  if new.invited_at is null
     and exists (select 1 from public.profiles)
     and session_user = 'supabase_auth_admin' then
    return new;
  end if;

  insert into public.profiles (id, email, role)
  values (
    new.id,
    new.email,
    case when (select count(*) from public.profiles) = 0 then 'chef' else 'assistant' end
  )
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$ language plpgsql security definer set search_path = public;

-- Invitation : GoTrue insère le compte sans invited_at, puis le renseigne. Le profil est créé à ce moment-là.
drop trigger if exists on_auth_user_invited on auth.users;
create trigger on_auth_user_invited
  after update of invited_at on auth.users
  for each row
  when (old.invited_at is null and new.invited_at is not null)
  execute function public.handle_new_auth_user();
