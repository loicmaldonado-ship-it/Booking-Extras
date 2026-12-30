-- « ⚠️ Mail revenu » (30/12/2026, Loïc) : l'adresse d'un profil (ou de son agent) ne marche pas, le mail est revenu dans
-- la boîte d'envoi. Rangé par ADRESSE et non par profil : corriger l'adresse sur la fiche retire l'alerte, et la fusion
-- de deux fiches n'est pas concernée.
create table if not exists public.emails_revenus (
  email text primary key check (email = lower(btrim(email)) and email <> ''),
  revenu_le timestamptz not null,
  raison text not null check (raison in ('introuvable', 'pleine', 'refuse'))
);
alter table public.emails_revenus enable row level security;
revoke all on table public.emails_revenus from public, anon, authenticated;
grant all on public.emails_revenus to service_role;

-- L'adresse n'est plus sur aucune fiche (corrigée, effacée, fiche supprimée ou anonymisée) : on ne la garde pas.
create or replace function public.oublier_email_revenu()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.email is not distinct from old.email and new.agent_email is not distinct from old.agent_email then
    return null;
  end if;
  delete from public.emails_revenus r
  where r.email in (lower(btrim(old.email)), lower(btrim(old.agent_email)))
    and not exists (
      select 1 from public.figurants f where lower(btrim(f.email)) = r.email or lower(btrim(f.agent_email)) = r.email
    );
  return null;
end;
$$;
revoke all on function public.oublier_email_revenu() from public, anon, authenticated;

drop trigger if exists figurants_oublier_email_revenu on public.figurants;
create trigger figurants_oublier_email_revenu
after delete or update of email, agent_email on public.figurants
for each row execute function public.oublier_email_revenu();

-- Dernier échange avec chaque personne, sur un projet : « Éléa lui a écrit il y a 2 jours », « A répondu il y a 3 h ».
-- Une ligne par personne, au lieu de relire tout l'historique (mails et textos envoyés par l'équipe, réponses).
create index if not exists textos_file_figurant_idx on public.textos_file (figurant_id, envoye_le desc) where figurant_id is not null;

create or replace function public.derniers_echanges(p_projet uuid, p_figurants uuid[])
returns table (figurant_id uuid, sens text, canal text, categorie text, le timestamptz, par text)
language sql
stable
security definer
set search_path = ''
as $$
  select distinct on (x.figurant_id) x.figurant_id, x.sens, x.canal, x.categorie, x.le, p.prenom
  from (
    select m.figurant_id,
           case when m.sender = 'staff' then 'envoi' else 'reponse' end as sens,
           case when m.mail_message_id like 'sms:%' then 'texto' else 'message' end as canal,
           m.categorie, m.created_at as le, m.envoye_par as auteur
    from public.figurant_messages m
    where m.figurant_id = any (p_figurants)
      and (m.projet_id is null or m.projet_id = p_projet)
      and m.categorie is distinct from 'espace_perso'
    union all
    select t.figurant_id, 'envoi', 'texto', null, t.envoye_le, t.profile_id
    from public.textos_file t
    where t.figurant_id = any (p_figurants)
      and t.statut = 'envoye' and t.envoye_le is not null
      and (t.projet_id is null or t.projet_id = p_projet)
  ) x
  left join public.profiles p on p.id = x.auteur
  order by x.figurant_id, x.le desc;
$$;
revoke all on function public.derniers_echanges(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.derniers_echanges(uuid, uuid[]) to service_role;

notify pgrst, 'reload schema';
