-- Assistant·e d'agent (09/12/2026, demande de Loïc) : rangé·e avec l'agent dans le répertoire ; mis·e en copie,
-- comme l'agent, des mails du Casting (jamais des envois Booking : figuration, silhouette, doublure).
alter table public.agents
  add column if not exists assistant_nom text,
  add column if not exists assistant_email text,
  add column if not exists assistant_telephone text;
