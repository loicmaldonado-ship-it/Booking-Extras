"use client";

import { useEffect } from "react";
import { definirTitreOnglet } from "@/lib/onglet/titre";

// Donne son titre à l'onglet du navigateur (« Bookings · HG · 19/12 »). Posé par la page, avec ce qu'elle a déjà lu.
export function TitreOnglet({ titre }: { titre: string }) {
  useEffect(() => {
    definirTitreOnglet(titre);
    return () => definirTitreOnglet(null);
  }, [titre]);
  return null;
}
