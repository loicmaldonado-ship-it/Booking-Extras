"use server";

import { createServerSupabaseClient } from "@/lib/supabase/server";
import { nomComplet } from "@/lib/noms";
import { datesAvant16Ans } from "./seize-ans-regles";

// Avant d'ajouter des dates à des profils : lesquelles tombent avant leurs 16 ans. Lecture avec les droits de la
// personne connectée (elle ne lit que les fiches qu'elle voit déjà). Jamais bloquant : sans réponse, pas d'alerte.
export async function moins16AuxDates(figurantIds: string[], dates: string[]): Promise<{ nom: string; seizeAnsLe: string; dates: string[] }[]> {
  const ids = [...new Set(figurantIds)].slice(0, 500);
  const jours = dates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).slice(0, 120);
  if (ids.length === 0 || jours.length === 0) return [];
  const supabase = await createServerSupabaseClient();
  // Né·es après (première date choisie − 16 ans) : les seul·es qui peuvent avoir moins de 16 ans à l'une des dates.
  const premiere = [...jours].sort()[0];
  const borne = `${Number(premiere.slice(0, 4)) - 16}${premiere.slice(4)}`;
  const { data } = await supabase.from("figurants").select("prenom, nom, date_naissance").in("id", ids).gt("date_naissance", borne).order("nom").order("prenom");
  return datesAvant16Ans((data ?? []).map((f) => ({ nom: nomComplet(f), naissance: f.date_naissance })), jours);
}
