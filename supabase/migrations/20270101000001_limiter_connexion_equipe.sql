-- Connexion de l'équipe : limite de tentatives (les comptes candidats en avaient déjà une, pas ceux de l'équipe).
-- Fenêtre de 15 minutes. Clés : HMAC calculés par le serveur, aucune adresse IP ni email en clair n'est stockée.
--   connexion : 6 essais ratés par personne et par connexion internet, 30 par compte, 60 par connexion internet
--   oubli     : 5 demandes de lien par compte, 20 par connexion internet
-- Le plafond par compte est volontairement plus haut que celui de la paire : quelqu'un qui essaie des mots de passe
-- depuis ailleurs ne doit pas pouvoir bloquer trop facilement la vraie personne.
create or replace function public.consommer_limite_equipe(p_usage text, p_account_hash text, p_ip_hash text, p_pair_hash text)
returns boolean language plpgsql security invoker set search_path = '' as $fn$
declare k record; n integer; autorise boolean := true; lim_compte integer; lim_reseau integer; lim_paire integer;
begin
  if p_usage = 'connexion' then lim_compte := 30; lim_reseau := 60; lim_paire := 6;
  elsif p_usage = 'oubli' then lim_compte := 5; lim_reseau := 20; lim_paire := 5;
  else return false; end if;
  if p_account_hash is null or p_ip_hash is null or p_pair_hash is null
     or p_account_hash !~ '^[0-9a-f]{64}$' or p_ip_hash !~ '^[0-9a-f]{64}$' or p_pair_hash !~ '^[0-9a-f]{64}$'
     or p_account_hash = p_ip_hash or p_account_hash = p_pair_hash or p_ip_hash = p_pair_hash then return false; end if;
  -- Ordre commun des verrous : évite les interblocages entre requêtes concurrentes.
  for k in select * from (values (p_account_hash, lim_compte), (p_ip_hash, lim_reseau), (p_pair_hash, lim_paire)) as cles(hash, lim) order by hash loop
    insert into public.candidate_auth_attempts as a (key_hash, period_started_at, attempts) values (k.hash, now(), 1)
    on conflict (key_hash) do update set
      attempts = case when a.period_started_at <= now() - interval '15 minutes' then 1 else least(a.attempts + 1, 1000000) end,
      period_started_at = case when a.period_started_at <= now() - interval '15 minutes' then now() else a.period_started_at end
    returning attempts into n;
    autorise := autorise and n <= k.lim;
  end loop;
  delete from public.candidate_auth_attempts where period_started_at < now() - interval '24 hours';
  return autorise;
end $fn$;

-- Connexion réussie : l'essai est rendu, seuls les échecs comptent. La paire repart de zéro ; le compte et la
-- connexion internet ne perdent qu'un essai, pour qu'un compte valide ne serve pas à effacer le compteur des autres.
create or replace function public.rendre_limite_equipe(p_account_hash text, p_ip_hash text, p_pair_hash text)
returns void language plpgsql security invoker set search_path = '' as $fn$
declare k record;
begin
  for k in select * from (values (p_account_hash, false), (p_ip_hash, false), (p_pair_hash, true)) as cles(hash, zero) order by hash loop
    update public.candidate_auth_attempts a
      set attempts = case when k.zero then 0 else greatest(a.attempts - 1, 0) end
      where a.key_hash = k.hash;
  end loop;
end $fn$;

revoke all on function public.consommer_limite_equipe(text, text, text, text) from public, anon, authenticated;
revoke all on function public.rendre_limite_equipe(text, text, text) from public, anon, authenticated;
grant execute on function public.consommer_limite_equipe(text, text, text, text) to service_role;
grant execute on function public.rendre_limite_equipe(text, text, text) to service_role;
