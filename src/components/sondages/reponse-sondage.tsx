"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { repondreSondage } from "@/lib/sondages/sondage-actions";
import { jourEcrit } from "@/lib/sondages/sondage-regles";

const CHOIX = "flex-1 border-2 border-border-strong px-3 py-3 text-sm font-semibold text-text";
const CHOISI = "border-coral bg-coral text-ink";

// Page publique du sondage : une ligne par date, deux boutons francs (« Disponible » / « Pas disponible »), puis
// « Envoyer ma réponse ». La personne peut revenir corriger avec le même lien.
export function ReponseSondage({
  token,
  dates,
  dejaRepondu,
  disposInitiales,
}: {
  token: string;
  dates: string[];
  dejaRepondu: boolean;
  disposInitiales: string[];
}) {
  const [reponses, setReponses] = useState<Record<string, boolean>>(() =>
    dejaRepondu ? Object.fromEntries(dates.map((d) => [d, disposInitiales.includes(d)])) : {}
  );
  const [enCours, demarrer] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  // « envoye » : la réponse affichée est bien celle qui est enregistrée.
  const [envoye, setEnvoye] = useState(dejaRepondu);
  const complet = dates.every((d) => typeof reponses[d] === "boolean");

  function choisir(date: string, dispo: boolean) {
    setReponses((r) => ({ ...r, [date]: dispo }));
    setEnvoye(false);
    setErreur(null);
  }

  function envoyer() {
    demarrer(async () => {
      const res = await repondreSondage(token, reponses);
      if (res.error) setErreur(res.error);
      else setEnvoye(true);
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-3">
        {dates.map((d) => (
          <li key={d} className="flex flex-col gap-1.5">
            <span className="text-base font-bold text-text">{jourEcrit(d)}</span>
            <span className="flex gap-2" role="group" aria-label={jourEcrit(d)}>
              <button type="button" aria-pressed={reponses[d] === true} onClick={() => choisir(d, true)} className={cn(CHOIX, reponses[d] === true && CHOISI)}>
                Disponible
              </button>
              <button type="button" aria-pressed={reponses[d] === false} onClick={() => choisir(d, false)} className={cn(CHOIX, reponses[d] === false && CHOISI)}>
                Pas disponible
              </button>
            </span>
          </li>
        ))}
      </ul>
      {erreur && (
        <p role="alert" className="text-sm font-semibold text-text">
          ⚠️ {erreur}
        </p>
      )}
      {envoye ? (
        <p role="status" className="rounded-xl border-2 border-text bg-ink px-3 py-2 text-sm font-semibold text-text">
          ✓ Merci, c&apos;est noté. Tu peux corriger ta réponse avec ce même lien.
        </p>
      ) : (
        <Button type="button" disabled={enCours || !complet} onClick={envoyer} className="w-full py-3 text-base">
          {enCours ? "Envoi…" : complet ? "Envoyer ma réponse" : "Réponds pour chaque date"}
        </Button>
      )}
    </div>
  );
}
