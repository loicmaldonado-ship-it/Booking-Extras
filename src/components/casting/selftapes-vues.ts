"use client";

import { useSyncExternalStore } from "react";

// Selftapes ouvertes depuis l'arrivée sur le site : la mention disparaît tout de suite de la carte et du compteur du
// rôle, sans relire toute la page Casting. L'envoi vu est gardé : une nouvelle version repasse « à regarder ».
let ouvertes: ReadonlyMap<string, string> = new Map();
const abonnes = new Set<() => void>();
const VIDE: ReadonlyMap<string, string> = new Map();

export function noterOuverte(entryId: string, envoiDu: string) {
  if (ouvertes.get(entryId) === envoiDu) return;
  ouvertes = new Map(ouvertes).set(entryId, envoiDu);
  abonnes.forEach((f) => f());
}

function abonner(f: () => void) {
  abonnes.add(f);
  return () => {
    abonnes.delete(f);
  };
}

export function useOuvertes() {
  return useSyncExternalStore(abonner, () => ouvertes, () => VIDE);
}
