import { ageOnDate } from "./model";

// Temps de travail des enfants sur un tournage, selon l'âge.
// Moins de 16 ans : durées arrêtées par la commission des enfants du spectacle d'Île-de-France (« Guide de la
// commission », DRIEETS, version du 24/10/2022, II-A-1) — données « à titre indicatif, la commission apprécie au cas
// par cas ». 16-17 ans : règles générales des jeunes travailleurs (code du travail, L3162-1, L3162-3, L3164-1,
// L3163-1 et 2). Repas, maquillage/habillage, trajets et attente entre les prises ne comptent pas dans ce temps.
export type TempsTravail = {
  tranche: string;
  // « 3 h par jour, pause après 1 h 30 »
  ecole: string;
  vacances: string | null; // null = même règle toute l'année
  repos: string;
  nuit: string;
  court: string; // résumé d'une ligne pour les cartes
};
const NUIT_16 = "Pas de travail entre 20 h et 6 h (dérogation de l’inspection du travail possible jusqu’à minuit)";
const REPOS_16 = "14 h de repos entre deux journées";
const moins16 = (tranche: string, ecole: [string, string], vacances: [string, string]): TempsTravail => {
  const pareil = ecole[0] === vacances[0] && ecole[1] === vacances[1];
  return {
    tranche,
    ecole: `${ecole[0]} par jour, pause après ${ecole[1]}`,
    vacances: pareil ? null : `${vacances[0]} par jour, pause après ${vacances[1]}`,
    repos: REPOS_16,
    nuit: NUIT_16,
    court: pareil ? `${ecole[0]} par jour maximum, pause après ${ecole[1]}` : `${ecole[0]} par jour en période scolaire (pause après ${ecole[1]}) · ${vacances[0]} en vacances (pause après ${vacances[1]})`,
  };
};

export function tempsTravail(age: number | null): TempsTravail | null {
  if (age === null || age < 0 || age >= 18) return null;
  if (age < 3) return moins16("Moins de 3 ans", ["1 h", "30 min"], ["1 h", "30 min"]);
  if (age < 6) return moins16("3 à 5 ans", ["2 h", "1 h"], ["2 h", "1 h"]);
  if (age < 12) return moins16("6 à 11 ans", ["3 h", "1 h 30"], ["4 h", "2 h"]);
  if (age < 16) return moins16("12 à 15 ans", ["4 h", "2 h"], ["6 h", "3 h"]);
  return {
    tranche: "16-17 ans",
    ecole: "8 h par jour et 35 h par semaine, 30 min de pause après 4 h 30",
    vacances: null,
    repos: "12 h de repos entre deux journées",
    nuit: "Pas de travail entre 22 h et 6 h (dérogation de l’inspection du travail possible jusqu’à minuit)",
    court: "8 h par jour maximum (35 h par semaine), 30 min de pause après 4 h 30",
  };
}
export const tempsTravailLe = (naissance: string | null | undefined, date?: string) => tempsTravail(ageOnDate(naissance, date));
