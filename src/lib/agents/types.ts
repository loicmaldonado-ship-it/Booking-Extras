export type Agent = {
  id: string;
  nom: string;
  agence: string | null;
  email: string | null;
  telephone: string | null;
  // Assistant·e : en copie des mails du Casting avec l'agent.
  site_web: string | null;
  assistant_nom: string | null;
  assistant_email: string | null;
  assistant_telephone: string | null;
  created_at: string;
  updated_at: string;
};
