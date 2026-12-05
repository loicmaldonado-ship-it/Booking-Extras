"use client";

import { useState } from "react";
import { AnchorButton, Button } from "@/components/ui/button";
import { copierTexte } from "@/lib/copier-texte";

export function ExportMyroleButtons({ projetId, date }: { projetId?: string; date?: string }) {
  const [state, setState] = useState<"idle" | "copied" | "vide" | "error">("idle");

  if (!projetId || !date) {
    return (
      <p className="text-xs text-text-muted">
        Choisis un projet et une date pour exporter la journée vers Myrole (seuls les bookings
        confirmés sont inclus).
      </p>
    );
  }

  const query = new URLSearchParams({ projet_id: projetId, date }).toString();

  return (
    <div className="flex flex-wrap items-center gap-3">
      <AnchorButton href={`/bookings/export-myrole?${query}`} variant="secondary">
        Exporter Myrole (CSV)
      </AnchorButton>
      <Button
        type="button"
        variant="secondary"
        onClick={async () => {
          try {
            // Le texte arrive après la requête : on le passe en promesse, sans « await » avant la copie (Safari).
            const emails = fetch(`/bookings/export-myrole?${query}&format=emails`).then(async (res) => {
              if (!res.ok) throw new Error(await res.text());
              return res.text();
            });
            await copierTexte(emails);
            setState((await emails).trim() ? "copied" : "vide");
          } catch {
            setState("error");
          } finally {
            setTimeout(() => setState("idle"), 3000);
          }
        }}
      >
        {state === "copied" ? "Emails copiés !" : state === "vide" ? "Aucun email à copier" : state === "error" ? "Erreur : réessaie" : "Copier les emails"}
      </Button>
      <span className="min-w-0 text-xs text-text-muted">Seuls les bookings confirmés sont inclus.</span>
    </div>
  );
}
