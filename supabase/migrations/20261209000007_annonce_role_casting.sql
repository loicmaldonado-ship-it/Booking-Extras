-- Rôle de casting lié à une annonce (09/12/2026, Loïc) : depuis les candidatures de l'annonce, « Envoyer en
-- casting » propose directement ce rôle. Facultatif ; si le rôle est supprimé, le lien disparaît.
alter table public.annonces add column if not exists casting_role_id uuid references public.casting_roles (id) on delete set null;
create index if not exists annonces_casting_role_id_idx on public.annonces (casting_role_id);
