"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Modale } from "@/components/ui/modale";

// Bouton en haut de la page Agents qui ouvre son contenu dans une fenêtre, au lieu d'un long formulaire tout en bas.
// Fermée, la fenêtre reste en mémoire : ce qui a été saisi (message, agents cochés…) est retrouvé à la réouverture.
export function FenetreBouton({
  libelle,
  titre,
  principal = false,
  large = true,
  children,
}: {
  libelle: ReactNode;
  titre: ReactNode;
  principal?: boolean;
  large?: boolean;
  children: ReactNode;
}) {
  const [ouverte, setOuverte] = useState(false);
  const [dejaOuverte, setDejaOuverte] = useState(false);
  const ouvrir = () => {
    setDejaOuverte(true);
    setOuverte(true);
  };
  return (
    <>
      {principal ? (
        <Button type="button" onClick={ouvrir}>
          {libelle}
        </Button>
      ) : (
        <button type="button" onClick={ouvrir} className="rounded-full border-2 border-border-strong px-4 py-1.5 text-sm font-semibold hover:border-coral">
          {libelle}
        </button>
      )}
      {dejaOuverte && (
        <Modale large={large} titre={titre} masquee={!ouverte} onClose={() => setOuverte(false)}>
          {children}
        </Modale>
      )}
    </>
  );
}
