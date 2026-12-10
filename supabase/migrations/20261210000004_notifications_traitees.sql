-- Cloche (10/12/2026, demande de Loïc) : une notification peut être marquée « Traité », elle sort alors du panneau
-- pour toute l'équipe (comme « lu », qui vaut déjà pour toute l'équipe). Rien n'est supprimé : la ligne reste en base.
alter table public.notifications add column if not exists traite_at timestamptz;

-- Le panneau ne lit que ce qui n'est pas traité, du plus récent au plus ancien.
create index if not exists notifications_non_traitees_idx
  on public.notifications (created_at desc)
  where traite_at is null;
