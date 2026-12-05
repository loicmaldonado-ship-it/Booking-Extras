"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { JoursPanneau, type JourPanneau } from "./jours-panneau";
import { Modale } from "@/components/ui/modale";
import type { SelectionJours } from "@/lib/candidatures/jours-panel-snapshot";

import { Button } from "@/components/ui/button";
export function ReprendreJours({ personne, jours, projetId }: { personne: SelectionJours; jours: JourPanneau[]; projetId: string }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  return (
    <span>
      <Button variant="ghost" taille="petit" type="button" onClick={() => setOpen(true)}>
        {personne.nom} → gérer les autres journées
      </Button>
      {open && (
        <Modale titre="📋 Gérer les journées" sousTitre={personne.nom} onClose={() => setOpen(false)} large>
          <JoursPanneau jours={jours} projetId={projetId} selection={[personne]} onEnvoye={() => router.refresh()} />
        </Modale>
      )}
    </span>
  );
}
