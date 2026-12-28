"use client";

import { useLayoutEffect } from "react";
import { arriverPhoto } from "@/components/ui/effets";

// Fiche qui vient de s'ouvrir depuis une carte : la photo de la carte file jusqu'à la photo de la fiche (repérée par
// `data-photo-fiche`). Ne fait rien si on arrive autrement (adresse tapée, retour du navigateur).
export function PhotoArrivee({ id }: { id: string }) {
  useLayoutEffect(() => {
    arriverPhoto(id);
  }, [id]);
  return null;
}
