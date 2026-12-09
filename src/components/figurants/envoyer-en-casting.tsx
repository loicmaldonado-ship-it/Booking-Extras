"use client";

import { useState, useTransition } from "react";
import { AddToCastingBar } from "@/components/casting/add-to-casting-bar";
import { Button } from "@/components/ui/button";
import { Modale } from "@/components/ui/modale";
import { projetsPourEnvoi } from "@/lib/projets/choix-actions";

// « 🎬 Envoyer en casting » depuis une fiche (page du profil, aperçu 👁️ de n'importe quelle liste) : choisir le projet
// puis le rôle déjà créé. Les projets ne sont chargés qu'à l'ouverture.
export function EnvoyerEnCasting({
  figurantId,
  nom,
  taille,
  superposee = false,
}: {
  figurantId: string;
  nom: string;
  taille?: "petit";
  superposee?: boolean;
}) {
  const [ouverte, setOuverte] = useState(false);
  const [projets, setProjets] = useState<{ id: string; nom: string }[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function ouvrir() {
    setOuverte(true);
    setErreur(null);
    if (projets) return;
    startTransition(async () => {
      const res = await projetsPourEnvoi();
      if (res.error || !res.projets) return setErreur(res.error ?? "Impossible de charger les projets.");
      setProjets(res.projets);
    });
  }

  return (
    <>
      <Button type="button" variant="secondary" taille={taille} onClick={ouvrir}>
        🎬 Envoyer en casting
      </Button>
      {ouverte && (
        <Modale titre="🎬 Envoyer en casting" sousTitre={nom} onClose={() => setOuverte(false)} superposee={superposee}>
          {pending && !projets && <p className="text-sm text-text-muted">Chargement des projets…</p>}
          {erreur && (
            <p role="alert" className="text-sm font-medium text-danger">
              {erreur}
            </p>
          )}
          {projets && projets.length === 0 && <p className="text-sm">Aucun projet en cours.</p>}
          {projets && projets.length > 0 && <AddToCastingBar figurantIds={[figurantId]} projets={projets} />}
        </Modale>
      )}
    </>
  );
}
