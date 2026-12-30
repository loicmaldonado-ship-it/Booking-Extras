// Relève des réponses par texto, seulement sur demande (30/12/2026, Loïc). Les mails restent relevés tout seuls.
// Fichier sans dépendance : lu tel quel par les tests.

export type DemandeTextos = { demandeesLe: string | null; serviesLe: string | null };

// Une demande vaut une heure : si le Mac était éteint, elle ne se réveille pas toute seule le lendemain.
export const DUREE_DEMANDE_MS = 60 * 60_000;
// Le relais envoie 200 messages au plus par passage : en dessous de ce nombre, il n'en reste pas à lire.
const LOT_PLEIN = 100;

export function demandeActive(d: DemandeTextos, maintenant: number): boolean {
  if (!d.demandeesLe) return false;
  const age = maintenant - new Date(d.demandeesLe).getTime();
  return age < DUREE_DEMANDE_MS;
}

// Un lot reçu termine la demande s'il répond bien à elle : le relais a eu les numéros APRÈS le clic. Sinon (clic
// pendant un passage à vide), on attend le passage suivant.
export function demandeTerminee(d: DemandeTextos, recues: number): boolean {
  if (!d.demandeesLe || !d.serviesLe) return false;
  return new Date(d.serviesLe).getTime() >= new Date(d.demandeesLe).getTime() && recues < LOT_PLEIN;
}

export function phraseReleve(nouvelles: number): string {
  if (nouvelles === 0) return "Aucune nouvelle réponse par texto.";
  return `${nouvelles} nouvelle${nouvelles > 1 ? "s" : ""} réponse${nouvelles > 1 ? "s" : ""} par texto.`;
}
