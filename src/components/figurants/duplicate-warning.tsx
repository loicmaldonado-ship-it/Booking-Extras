"use client";

import { nomComplet } from "@/lib/noms";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Card, Badge } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useConfirmation } from "@/components/ui/confirmation";
import { mergeFigurants } from "@/lib/figurants/actions";
import type { PossibleDuplicate } from "@/lib/figurants/duplicates";

const REASON_LABEL: Record<PossibleDuplicate["reason"], string> = {
  telephone: "même numéro de téléphone",
  date_naissance_nom: "même date de naissance, nom proche",
};

export function DuplicateWarning({
  figurantId,
  figurantNom,
  duplicates,
}: {
  figurantId: string;
  figurantNom: string;
  duplicates: PossibleDuplicate[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const { confirmer, fenetre } = useConfirmation();

  async function merge(keepId: string, mergeId: string, label: string) {
    if (
      !(await confirmer({
        titre: `Fusionner avec « ${label} » ?`,
        detail:
          "Toutes les candidatures, bookings, essayages et messages seront réunis sur une seule fiche, l'autre sera supprimée. Cette action est irréversible.",
        bouton: "Oui, fusionner",
      }))
    )
      return;
    setError(null);
    startTransition(async () => {
      const result = await mergeFigurants(keepId, mergeId);
      if (result?.error) setError(result.error);
      router.refresh();
    });
  }

  const visible = duplicates.filter((d) => !dismissed.has(d.figurant.id));
  if (visible.length === 0) return null;

  return (
    <div className="flex flex-col gap-2">
      {fenetre}
      {error && <p className="text-xs text-danger">{error}</p>}
      {visible.map((d) => (
        <Card key={d.figurant.id} className="flex flex-col gap-2 border-yellow/50 bg-yellow/10">
          <p className="text-sm">
            <Badge tone="yellow">Doublon possible</Badge>{" "}
            Ressemble à <strong>
              {nomComplet(d.figurant)}
            </strong>{" "}
            ({REASON_LABEL[d.reason]})
            {d.figurant.ville ? ` · ${d.figurant.ville}` : ""}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={pending}
              onClick={() => merge(figurantId, d.figurant.id, nomComplet(d.figurant))}
            >
              Garder « {figurantNom} »
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={pending}
              onClick={() => merge(d.figurant.id, figurantId, figurantNom)}
            >
              Garder « {nomComplet(d.figurant)} »
            </Button>
            <Button variant="ghost" taille="petit"
              type="button"
              onClick={() => setDismissed((prev) => new Set([...prev, d.figurant.id]))}
            >
              Ce n&apos;est pas la même personne
            </Button>
          </div>
        </Card>
      ))}
    </div>
  );
}
