"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { marquerAdresseReglee } from "@/lib/email/mail-revenu-actions";

// Sur la fiche, à côté de l'adresse : ce qui s'est passé, et quoi faire.
export function MailRevenuAlerte({ figurantId, phrase }: { figurantId: string; phrase: string }) {
  const [pending, demarrer] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  return (
    <div role="status" className="flex flex-wrap items-center gap-2 rounded-xl border-2 border-text bg-ink p-2.5 text-sm text-text">
      <span className="min-w-0 flex-1">
        <strong className="font-bold">⚠️ {phrase}.</strong> Le dernier mail n&apos;est pas arrivé : corrige l&apos;adresse ou écris par texto.
      </span>
      <Button
        type="button"
        variant="ghost"
        taille="petit"
        disabled={pending}
        onClick={() =>
          demarrer(async () => {
            const res = await marquerAdresseReglee(figurantId);
            setErreur(res.error ?? null);
          })
        }
      >
        {pending ? "…" : "C'est réglé"}
      </Button>
      {erreur && <span role="alert" className="w-full text-danger">{erreur}</span>}
    </div>
  );
}
