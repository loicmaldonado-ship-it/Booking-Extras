"use client";

import { useState } from "react";

// Identifiants apparus depuis l'affichage précédent (profil ajouté dans une journée…) : sert à faire « arriver » la
// nouvelle ligne une fois. Au premier affichage de la page, rien n'est considéré comme nouveau.
export function useNouveaux(ids: string[]): Set<string> {
  const cle = ids.join(",");
  const [vu, setVu] = useState<{ cle: string; connus: Set<string> }>(() => ({ cle, connus: new Set(ids) }));
  const [nouveaux, setNouveaux] = useState<Set<string>>(() => new Set());
  if (cle !== vu.cle) {
    const arrives = ids.filter((id) => !vu.connus.has(id));
    setVu({ cle, connus: new Set([...vu.connus, ...ids]) });
    if (arrives.length > 0) setNouveaux(new Set(arrives));
  }
  return nouveaux;
}

// Vrai seulement si `valeur` vient de passer à vrai pendant que la page est affichée (pas au premier affichage) :
// sert à animer une seule fois « ✓ Complet », « CONFIRMÉ »…
export function useDevientVrai(valeur: boolean): boolean {
  const [precedente, setPrecedente] = useState(valeur);
  const [devenu, setDevenu] = useState(false);
  if (valeur !== precedente) {
    setPrecedente(valeur);
    setDevenu(valeur);
  }
  return devenu;
}
