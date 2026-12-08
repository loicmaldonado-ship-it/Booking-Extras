-- Profils envoyés par un agent : fiche dès la proposition (08/12/2026, demande de Loïc).
--
-- La fiche (base privée de comédien·nes) et l'entrée dans le rôle sont créées dès que l'agent envoie le profil ; la
-- boîte de réception reste comme suivi (retenir / refuser, import des photos de sa page, retour par mail).
-- Les photos de la proposition (envoyées par l'agent ou importées de sa page) sont recopiées sur la fiche au fur et à
-- mesure : cette colonne garde les chemins déjà recopiés, pour ne jamais créer de doublon en relançant l'import.

alter table public.casting_propositions_agents
  add column if not exists photos_sur_fiche text[] not null default '{}';
