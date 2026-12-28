"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useConfirmation } from "@/components/ui/confirmation";
import { setAnnonceEnLigne } from "@/lib/annonces/actions";

// Annonce masquée : bandeau en tête de la page de l'annonce, avec « Mettre en ligne ».
// La page le rend toujours (masquee = vrai ou faux) : l'affiche de la mise en ligne doit rester à l'écran même une
// fois la page à jour, quand l'annonce n'est déjà plus masquée.
export function BandeauAnnonceMasquee({
  id,
  titre,
  detail,
  masquee,
}: {
  id: string;
  titre: string;
  detail?: string;
  masquee: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  // Mise en ligne réussie : à la place du bandeau, l'annonce se déroule comme une affiche qu'on colle et « En ligne »
  // se pose dessus (animations, septième série). Elle reste le temps d'être lue, puis s'en va.
  const [enLigne, setEnLigne] = useState(false);
  useEffect(() => {
    if (!enLigne) return;
    const fin = window.setTimeout(() => setEnLigne(false), 3200);
    return () => window.clearTimeout(fin);
  }, [enLigne]);
  if (enLigne) {
    return (
      <div role="status" className="flex flex-col items-start gap-2">
        <div className="affiche-scene">
          <div className="affiche-deroule rounded-xl border-2 border-border-strong bg-ink px-5 py-4 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-wide text-text-muted">Annonce</p>
            <p className="break-words text-xl font-bold leading-tight text-text">{titre}</p>
            {detail && <p className="mt-1 text-sm text-text-muted">{detail}</p>}
          </div>
          <span className="affiche-rouleau" aria-hidden="true" />
          <span className="affiche-tampon" aria-hidden="true">En ligne</span>
        </div>
        <p className="text-sm font-semibold text-text">✓ L&apos;annonce est en ligne.</p>
      </div>
    );
  }
  if (!masquee) return null;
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
            else setEnLigne(true);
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
