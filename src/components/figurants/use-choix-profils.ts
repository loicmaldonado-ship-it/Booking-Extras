"use client";

import { useState } from "react";
import { chargerChoixProfils, type ChoixProfil } from "@/lib/figurants/choix-actions";

const ERREUR = "Impossible de charger la liste des profils. Réessaie.";

// Liste des profils pour les recherches « + Ajouter un profil », chargée au premier clic (voir choix-actions.ts) puis
// filtrée sur place. oublier() : la prochaine ouverture recharge (profils créés entre-temps, ou nouvel essai).
export function useChoixProfils() {
  const [profils, setProfils] = useState<ChoixProfil[] | null>(null);
  const [etat, setEtat] = useState<"attente" | "erreur" | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  function charger() {
    if (profils || etat === "attente") return;
    setEtat("attente");
    setErreur(null);
    chargerChoixProfils()
      .then((res) => {
        if (res.profils) {
          setProfils(res.profils);
          setEtat(null);
        } else {
          setErreur(res.error ?? ERREUR);
          setEtat("erreur");
        }
      })
      .catch(() => {
        setErreur(ERREUR);
        setEtat("erreur");
      });
  }

  function oublier() {
    if (etat === "attente") return;
    setProfils(null);
    setEtat(null);
    setErreur(null);
  }

  return { profils, enAttente: etat === "attente", erreur, charger, oublier };
}

// Texte de la liste déroulante tant que les profils ne sont pas là.
export function messageChoixProfils(erreur: string | null) {
  return erreur ? `${erreur} (Annuler puis rouvrir)` : "Chargement des profils…";
}
