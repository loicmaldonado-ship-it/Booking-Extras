-- Profils sensibles : contact réservé (10/12/2026, demande de Loïc).
--
-- « Il faut juste que certains profils touchy […] leur contact soit jamais à la vue de personne d'autre que nous »,
-- nous = Loïc, Mathieu, Marie et Jodie seulement (pas leurs assistant·es).
--
-- Plus de cent écrans et envois lisent l'email et le téléphone d'une fiche : les masquer un par un laisserait
-- forcément un trou. Le contact d'un profil sensible QUITTE donc la fiche : il est rangé dans une table à part,
-- lisible des seuls comptes désignés, et la fiche garde email / téléphone / adresse vides, quel que soit l'écran
-- ou le compte qui la lit. Un déclencheur empêche qu'un contact y soit réécrit.
--
-- Conséquence acceptée par Loïc : un profil sensible n'a pas de compte sur le site (l'email sert d'identifiant).

-- 1. Les comptes qui voient les contacts réservés. Colonne protégée comme le rôle (voir plus bas) : elle ne se
--    change que par une migration ou le client de service.
alter table public.profiles add column if not exists voit_profils_sensibles boolean not null default false;

update public.profiles set voit_profils_sensibles = true
where lower(email) in ('loicmaldonado@gmail.com', 'mathieumanson99@gmail.com', 'marie.krjn@gmail.com', 'jodie.bono@gmail.com')
  and not voit_profils_sensibles;

do $$
begin
  raise notice 'Comptes qui voient les contacts réservés : %', (select count(*) from public.profiles where voit_profils_sensibles);
end;
$$;

create or replace function public.prevent_profile_privilege_escalation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.role() is distinct from 'service_role' and (
    new.id is distinct from old.id
    or new.acces_complet is distinct from old.acces_complet
    or new.voit_profils_sensibles is distinct from old.voit_profils_sensibles
    or new.role is distinct from old.role
    or new.is_owner is distinct from old.is_owner
    or new.comedien_pool_id is distinct from old.comedien_pool_id
    or new.sections_autorisees is distinct from old.sections_autorisees
    or new.gmail_smtp_user is distinct from old.gmail_smtp_user
    or new.gmail_smtp_app_password is distinct from old.gmail_smtp_app_password
    or new.email_espace_perso_template is distinct from old.email_espace_perso_template
    or new.email_magic_link_template is distinct from old.email_magic_link_template
    or new.email is distinct from old.email
  ) then
    raise exception 'Modification de champs protégés interdite'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function public.voit_profils_sensibles()
returns boolean language sql stable security definer set search_path = '' as $fn$
  select public.staff_session_is_current()
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.voit_profils_sensibles);
$fn$;
revoke all on function public.voit_profils_sensibles() from public, anon;
grant execute on function public.voit_profils_sensibles() to authenticated, service_role;

-- 2. La fiche et le coffre.
alter table public.figurants add column if not exists sensible boolean not null default false;

create table if not exists public.figurant_contacts_reserves (
  figurant_id uuid primary key references public.figurants(id) on delete cascade,
  email text,
  telephone text,
  adresse text,
  email_myrole text,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null
);
create index if not exists figurant_contacts_reserves_email_idx on public.figurant_contacts_reserves (lower(email)) where email is not null;

alter table public.figurant_contacts_reserves enable row level security;
revoke all on public.figurant_contacts_reserves from public, anon;
grant select, insert, update, delete on public.figurant_contacts_reserves to authenticated;
grant select, insert, update, delete on public.figurant_contacts_reserves to service_role;

drop policy if exists "contacts reserves aux comptes designes" on public.figurant_contacts_reserves;
create policy "contacts reserves aux comptes designes" on public.figurant_contacts_reserves
  for all to authenticated
  using ((select public.voit_profils_sensibles()))
  with check ((select public.voit_profils_sensibles()));

-- 3. Une fiche sensible ne porte jamais de contact, quel que soit le parcours qui l'écrit (formulaire, ajout rapide,
--    lien de casting, import…), et ne peut pas recevoir de compte.
create or replace function public.vider_contact_profil_sensible()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.sensible then
    if new.acces_compte then
      raise exception 'Ce profil a un contact réservé : il ne peut pas avoir de compte sur le site.'
        using errcode = 'P0001', hint = 'profil_sensible';
    end if;
    new.email := null;
    new.telephone := null;
    new.adresse := null;
    new.email_myrole := null;
    -- Position calculée depuis l'adresse : effacée avec elle.
    new.lat := null;
    new.lng := null;
    new.geo_cle := null;
    -- « A un compte Myrole » n'est pas un contact : gardé tel quel (le formulaire le déduit du mail Myrole, vide ici).
    if tg_op = 'UPDATE' and old.sensible then
      new.compte_myrole := old.compte_myrole;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists figurants_vider_contact_sensible on public.figurants;
create trigger figurants_vider_contact_sensible
before insert or update on public.figurants
for each row execute function public.vider_contact_profil_sensible();

-- 4. Réserver / rendre le contact, d'un seul tenant (rien n'est perdu si une étape échoue). Appelée avec la session
--    de la personne connectée : la base revérifie qu'elle fait partie des comptes désignés.
create or replace function public.reserver_contact_profil(p_figurant uuid, p_oui boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  f public.figurants%rowtype;
  c public.figurant_contacts_reserves%rowtype;
begin
  if not public.voit_profils_sensibles() then
    raise exception 'Réservé aux comptes désignés.' using errcode = '42501';
  end if;
  select * into f from public.figurants where id = p_figurant for update;
  if not found then
    raise exception 'Profil introuvable.' using errcode = 'P0002';
  end if;

  if p_oui then
    if f.sensible then return; end if;
    if f.acces_compte then
      raise exception 'Ce profil a un compte sur le site : son contact ne peut pas être réservé.'
        using errcode = 'P0001', hint = 'a_un_compte';
    end if;
    insert into public.figurant_contacts_reserves (figurant_id, email, telephone, adresse, email_myrole, updated_by)
    values (f.id, f.email, f.telephone, f.adresse, f.email_myrole, auth.uid())
    on conflict (figurant_id) do update
      set email = excluded.email, telephone = excluded.telephone, adresse = excluded.adresse,
          email_myrole = excluded.email_myrole, updated_at = now(), updated_by = excluded.updated_by;
    -- Le déclencheur vide le contact de la fiche.
    update public.figurants set sensible = true where id = f.id;
  else
    if not f.sensible then return; end if;
    select * into c from public.figurant_contacts_reserves where figurant_id = f.id;
    update public.figurants
      set sensible = false, email = c.email, telephone = c.telephone, adresse = c.adresse, email_myrole = c.email_myrole
      where id = f.id;
    delete from public.figurant_contacts_reserves where figurant_id = f.id;
  end if;
end;
$$;
revoke all on function public.reserver_contact_profil(uuid, boolean) from public, anon;
grant execute on function public.reserver_contact_profil(uuid, boolean) to authenticated;
