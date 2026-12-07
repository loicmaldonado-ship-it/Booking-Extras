// Déconnexion de l'équipe (chef·fe/assistant·es) après 1 h SANS ACTIVITÉ (07/12/2026 ; avant : 1 h après la
// connexion), indépendamment du rafraîchissement automatique du token Supabase — sans ça une session ouverte
// resterait valide indéfiniment tant que l'onglet tourne. Contrôlé en base (staff_session_is_current +
// staff_sessions_activite) ; le cookie de début n'est plus qu'indicatif.
export const SESSION_STARTED_AT_COOKIE = "session_started_at";
export const SESSION_MAX_AGE_SECONDS = 60 * 60;
