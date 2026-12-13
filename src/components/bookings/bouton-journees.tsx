"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Modale } from "@/components/ui/modale";
import { CalendrierJournees } from "@/components/bookings/calendrier-journees";
import { deleteJournee } from "@/lib/bookings/actions";

// Bookings en une seule page (12/12/2026) : les journées se créent depuis la journée ouverte, dans une fenêtre, sans
// repasser par une page de liste. Un jour déjà créé (dans le calendrier) ouvre sa journée.
export function BoutonJournees({
  projetId,
  existantes,
  debutProjet,
  finProjet,
  aujourdhui,
}: {
  projetId: string;
  // date -> numéro de journée (J1, J2…)
  existantes: Record<string, number>;
  debutProjet: string | null;
  finProjet: string | null;
  aujourdhui: string;
}) {
  const [ouverte, setOuverte] = useState(false);
  return (
    <>
      <Button type="button" variant="secondary" taille="petit" className="mb-1.5 shrink-0" onClick={() => setOuverte(true)} title="Créer une ou plusieurs journées de tournage">
        ＋ Journées
      </Button>
      {ouverte && (
        <Modale
          titre="📅 Créer des journées de tournage"
          sousTitre="Clique les jours à créer, puis « Créer ». Un jour déjà créé ouvre sa journée."
          onClose={() => setOuverte(false)}
          large
        >
          <CalendrierJournees
            projetId={projetId}
            existantes={existantes}
            debutProjet={debutProjet}
            finProjet={finProjet}
            aujourdhui={aujourdhui}
            enFenetre
            onOuvrirJournee={() => setOuverte(false)}
          />
        </Modale>
      )}
    </>
  );
}

// Une journée sans aucun booking peut être supprimée depuis la journée elle-même, en deux temps. Ensuite, Bookings
// rouvre sur la journée la plus proche.
export function SupprimerJourneeVide({ journeeId }: { journeeId: string }) {
  const router = useRouter();
  const [confirme, setConfirme] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function supprimer() {
    setErreur(null);
    startTransition(async () => {
      const res = await deleteJournee(journeeId);
      if (res?.error) {
        setErreur(res.error);
        setConfirme(false);
      } else {
        // Bookings rouvre sur la journée la plus proche ; les pages gardées en mémoire (30 s) montrent encore la
        // journée supprimée dans leur rangée : on les fait relire.
        router.push("/bookings");
        router.refresh();
      }
    });
  }

  if (!confirme) {
    return (
      <span className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="secondary" onClick={() => setConfirme(true)} title="Cette journée ne contient aucun booking">
          🗑️ Supprimer la journée
        </Button>
        {erreur && <span role="alert" className="text-sm font-semibold text-text">⚠️ {erreur}</span>}
      </span>
    );
  }
  return (
    <span className="flex flex-wrap items-center gap-2 rounded-full border-2 border-border-strong bg-ink px-3 py-1">
      <span className="text-sm font-semibold">Supprimer cette journée vide ?</span>
      <Button type="button" taille="petit" disabled={pending} onClick={supprimer}>
        {pending ? "Suppression…" : "Oui, supprimer"}
      </Button>
      <Button type="button" variant="secondary" taille="petit" disabled={pending} onClick={() => setConfirme(false)}>
        Annuler
      </Button>
    </span>
  );
}
