"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { copierTexte } from "@/lib/copier-texte";

// Copie la fiche (nom, rôle, contact, mensurations) en texte, à coller dans un mail ou un message.
export function CopierFicheMensu({ texte }: { texte: string }) {
  const [etat, setEtat] = useState<"" | "ok" | "erreur">("");
  return (
    <div className="flex items-center gap-2">
      <Button
        type="button"
        variant="secondary"
        onClick={() => {
          copierTexte(texte)
            .then(() => setEtat("ok"))
            .catch(() => setEtat("erreur"));
        }}
      >
        📋 Copier le texte
      </Button>
      {etat && (
        <span role="status" className={etat === "ok" ? "text-sm font-medium text-turquoise" : "text-sm text-danger"}>
          {etat === "ok" ? "Copié : colle-le dans ton mail ou ton message." : "Copie impossible : sélectionne le texte à la main."}
        </span>
      )}
    </div>
  );
}
