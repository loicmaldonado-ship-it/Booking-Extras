"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useConfirmation } from "@/components/ui/confirmation";
import { setAnnonceEnLigne } from "@/lib/annonces/actions";

// Annonce masquée : bandeau en tête de la page de l'annonce, avec « Mettre en ligne ».
export function BandeauAnnonceMasquee({ id }: { id: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-yellow/60 bg-yellow/10 px-4 py-3">
      <div className="text-sm">
        <p className="font-semibold">🙈 Annonce masquée : personne ne la voit encore.</p>
        <p className="text-text-muted">
          Elle n&apos;apparaît pas sur le site et son lien affiche « pas encore en ligne ». Prépare-la tranquillement
          (profils, questions, dates, moodboard), puis mets-la en ligne.
        </p>
        {erreur && <p className="mt-1 text-danger">{erreur}</p>}
      </div>
      <Button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setErreur(null);
            const res = await setAnnonceEnLigne(id, true);
            if (res.error) setErreur(res.error);
            router.refresh();
          })
        }
      >
        {pending ? "Mise en ligne…" : "Mettre en ligne"}
      </Button>
    </div>
  );
}

// Annonce en ligne : bouton pour la retirer de la vue du public (sans la fermer).
export function MasquerAnnonceButton({ id }: { id: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const { confirmer, fenetre } = useConfirmation();
  return (
    <>
      <Button
        type="button"
        variant="secondary"
        disabled={pending}
        onClick={async () => {
          if (
            !(await confirmer({
              titre: "Masquer l'annonce ?",
              detail: "Elle disparaît du site et son lien n'accepte plus de candidature jusqu'à sa remise en ligne.",
              bouton: "Oui, masquer",
              reversible: true,
            }))
          )
            return;
          startTransition(async () => {
            const res = await setAnnonceEnLigne(id, false);
            if (res.error) window.alert(res.error);
            router.refresh();
          });
        }}
      >
        {pending ? "…" : "Masquer l'annonce"}
      </Button>
      {fenetre}
    </>
  );
}
