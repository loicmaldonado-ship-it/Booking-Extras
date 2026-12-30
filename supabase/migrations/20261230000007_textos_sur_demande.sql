-- Réponses par texto : relevées seulement sur demande (30/12/2026, Loïc : « on relève par texto que sur demande »). Les
-- échanges avec les profils passent surtout par mail ; les textos qui remontaient tout seuls mélangeaient les bulles.
-- Le relais du Mac demande toujours les numéros à lire : sans demande en cours, le site répond « aucun », et il ne lit
-- rien (son repère n'avance pas : au clic suivant, il reprend où il en était).
alter table public.relais_textos add column if not exists reponses_demandees_le timestamptz;
-- Dernière fois où le site a donné des numéros au relais pour une demande.
alter table public.relais_textos add column if not exists reponses_servies_le timestamptz;
-- Réponses arrivées pour la dernière demande.
alter table public.relais_textos add column if not exists reponses_nouvelles integer not null default 0;

notify pgrst, 'reload schema';
