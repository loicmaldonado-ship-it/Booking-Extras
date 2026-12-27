-- Mineurs (27/12/2026) : le lien de dépôt part par mail aux représentants, et peut être allongé.
-- Un lien dure 7 jours ; l'équipe peut l'allonger de 7 jours à la fois, sans dépasser 60 jours depuis sa création.
alter table public.minor_links drop constraint minor_links_check;
alter table public.minor_links add constraint minor_links_check check(expires_at>created_at and expires_at<=created_at+interval '60 days');
alter table public.minor_links add column sent_at timestamptz, add column sent_count smallint not null default 0 check(sent_count between 0 and 2);
notify pgrst,'reload schema';
