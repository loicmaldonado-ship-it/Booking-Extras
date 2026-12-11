"use server";

import { getValeursAptitudes } from "@/lib/figurants/aptitudes-data";
import { CHAMPS_APTITUDES, vocabulaireAptitude, type CleAptitude } from "@/lib/figurants/aptitudes";

// Valeurs courantes de la Base Profils à proposer pendant la saisie des langues, sports et aptitudes, en plus des
// suggestions (qui sont déjà dans le code). Seules les valeurs partagées par au moins PROFILS_MIN_VOCABULAIRE profils
// sont renvoyées, sans le nombre de profils : rien qui permette de reconnaître quelqu'un. Appelée aussi depuis les
// formulaires publics (candidature, inscription).
export async function vocabulaireAptitudesCourant(): Promise<Record<CleAptitude, string[]>> {
  const valeurs = await getValeursAptitudes();
  return Object.fromEntries(
    CHAMPS_APTITUDES.map((c) => [c.cle, vocabulaireAptitude(c.suggestions, valeurs[c.cle]).slice(c.suggestions.length)])
  ) as Record<CleAptitude, string[]>;
}
