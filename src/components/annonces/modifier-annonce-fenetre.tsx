"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Modale } from "@/components/ui/modale";
import { AnnonceForm } from "@/components/annonces/annonce-form";
import { updateAnnonce } from "@/lib/annonces/actions";
import type { Annonce } from "@/lib/annonces/types";

// « ✏️ Modifier l'annonce » depuis ses candidatures : le formulaire s'ouvre dans une fenêtre (comme Calibrer au
// Casting) et l'enregistrement ramène aux candidatures.
export function ModifierAnnonceFenetre({ annonce, projets }: { annonce: Annonce; projets: { id: string; nom: string }[] }) {
  const [ouverte, setOuverte] = useState(false);
  return (
    <>
      <Button type="button" variant="secondary" onClick={() => setOuverte(true)}>
        ✏️ Modifier l&apos;annonce
      </Button>
      {ouverte && (
        <Modale titre={`✏️ Modifier « ${annonce.titre} »`} onClose={() => setOuverte(false)} tresLarge>
          <AnnonceForm
            action={updateAnnonce.bind(null, annonce.id)}
            annonce={annonce}
            projets={projets}
            retour={`/candidatures?annonce_id=${annonce.id}`}
          />
        </Modale>
      )}
    </>
  );
}
