// Date limite d'envoi d'une selftape pour UNE personne (16/12/2026, rappel de selftape) : celle du rôle, ou la date
// repoussée pour elle par un rappel si elle est plus tardive. Un rôle sans date limite reste ouvert pour tout le monde
// (une date personnelle seule ne ferme rien). Même règle dans la base : migration 20261216000001.

export function dateLimiteEffective(dateRole: string | null | undefined, datePerso: string | null | undefined): string | null {
  if (!dateRole) return null;
  if (datePerso && datePerso > dateRole) return datePerso;
  return dateRole;
}

// Même comparaison que la base : date du jour en UTC.
export function dateLimitePassee(dateLimite: string | null | undefined, maintenant: Date = new Date()): boolean {
  return !!dateLimite && dateLimite < maintenant.toISOString().slice(0, 10);
}
