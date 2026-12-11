// Bookings en une seule page (12/12/2026, demande de Loïc : « on passe trop d'une page à une autre ») : la section
// s'ouvre directement sur une journée. Partie pure, importable telle quelle dans les tests.

// La journée sur laquelle ouvrir Bookings : la prochaine à venir (aujourd'hui compris) ; si tout est passé, la
// dernière ; sans journée, rien.
export function journeeParDefaut(dates: string[], aujourdhui: string): string | null {
  const triees = [...dates].sort();
  return triees.find((d) => d >= aujourdhui) ?? triees[triees.length - 1] ?? null;
}
