"use client";

import { useEffect, useRef } from "react";
import { lancerRetourAvion } from "@/components/ui/effets";

// Réponse arrivée pendant que la page est affichée : un avion revient se poser sur la carte de la personne. Seulement
// pour une ligne qu'on affichait déjà sans réponse : ni au premier affichage, ni en changeant de journée.
export function useRetourAvion(lignes: { id: string; figurant_id?: string | null; reponse_recue: boolean }[]) {
  const avant = useRef<Map<string, boolean> | null>(null);
  useEffect(() => {
    const connues = avant.current;
    avant.current = new Map(lignes.map((l) => [l.id, l.reponse_recue]));
    if (!connues) return;
    const arrivees = lignes.filter((l) => l.reponse_recue && connues.get(l.id) === false).map((l) => l.figurant_id ?? "");
    if (arrivees.length > 0) lancerRetourAvion(arrivees);
  }, [lignes]);
}
