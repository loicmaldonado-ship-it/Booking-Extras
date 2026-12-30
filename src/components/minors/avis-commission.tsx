"use client";

import { useState, useTransition } from "react";
import { cn } from "@/lib/cn";
import { noterAvisCommission } from "@/lib/minors/avis-actions";
import type { AvisCommission as Avis } from "@/lib/minors/seize-ans-regles";

// « Une fois commission passée on peut mettre favorable ou pas » (Loïc, 30/12/2026). Deux choix ; recliquer celui qui
// est coché le retire. Avant la commission : rien à cocher, juste le rappel.
export function AvisCommission({ dossierId, avis, dateCommission, passee }: { dossierId: string; avis: Avis | null; dateCommission: string | null; passee: boolean }) {
  const [choix, setChoix] = useState<Avis | null>(avis);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, start] = useTransition();
  if (!dateCommission) return <p className="text-sm font-semibold">⚠️ Commission DRIEETS : date à choisir dans les réglages du projet.</p>;
  if (!passee) return <p className="text-sm font-semibold">⚠️ Commission DRIEETS pas encore passée ({dateCommission}). L’avis se notera ici ensuite.</p>;
  const noter = (a: Avis) => {
    const suivant = choix === a ? null : a;
    const avant = choix;
    setChoix(suivant);
    setErreur(null);
    start(async () => {
      const res = await noterAvisCommission(dossierId, suivant);
      if (res.error) {
        setChoix(avant);
        setErreur(res.error);
      }
    });
  };
  const bouton = (a: Avis, libelle: string) => (
    <button
      type="button"
      aria-pressed={choix === a}
      disabled={enCours}
      onClick={() => noter(a)}
      className={cn(
        "rounded-md border-2 px-3 py-1.5 text-sm font-semibold disabled:opacity-60",
        choix === a ? "border-coral bg-coral text-ink" : "border-border-strong text-text hover:border-text"
      )}
    >
      {libelle}
    </button>
  );
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold">Commission DRIEETS du {dateCommission} — avis :</span>
        {bouton("favorable", "Favorable")}
        {bouton("defavorable", "Défavorable")}
        {choix === null && <span className="text-sm font-semibold">⚠️ à noter</span>}
      </div>
      {erreur && <p role="alert" className="text-sm text-danger">{erreur}</p>}
    </div>
  );
}
