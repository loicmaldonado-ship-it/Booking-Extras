"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { confirmerReception } from "@/lib/messages/envois-actions";
import { confirmerConvocationPresentiel } from "@/lib/casting-presentiel/recu-actions";

// `presentiel` : convocation au casting présentiel (jeton de la carte de la journée), sinon message suivi d'une journée.
export function BienRecuBouton({ token, dejaConfirme, presentiel = false }: { token: string; dejaConfirme: boolean; presentiel?: boolean }) {
  const [fait, setFait] = useState(dejaConfirme);
  const [erreur, setErreur] = useState<string | null>(null);
  const [pending, demarrer] = useTransition();

  if (fait) {
    return <p className="rounded-xl bg-turquoise/15 px-4 py-3 text-center font-medium text-turquoise">✓ Merci, c&apos;est noté !</p>;
  }

  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        disabled={pending}
        onClick={() =>
          demarrer(async () => {
            const res = presentiel ? await confirmerConvocationPresentiel(token) : await confirmerReception(token);
            if (res.error) setErreur(res.error);
            else setFait(true);
          })
        }
        className="w-full py-3 text-base"
      >
        {pending ? "…" : "👍 Bien reçu"}
      </Button>
      {erreur && <p className="text-sm text-danger">{erreur}</p>}
    </div>
  );
}
