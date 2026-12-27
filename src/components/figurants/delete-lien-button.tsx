"use client";

import { useConfirmation } from "@/components/ui/confirmation";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteLien } from "@/lib/figurants/actions";

import { Button } from "@/components/ui/button";
/** Supprime un lien en affichant les erreurs renvoyées par la Server Action. */
export function DeleteLienButton({ lienId, figurantId }: { lienId: string; figurantId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const { confirmer, fenetre } = useConfirmation();

  async function supprimer() {
    if (!(await confirmer({ titre: "Supprimer ce lien ?", efface: `efface-${lienId}` }))) return;
    setError(null);
    startTransition(async () => {
      try {
        const result = await deleteLien(lienId, figurantId);
        if (result.error) {
          setError(result.error);
          return;
        }
        router.refresh();
      } catch {
        setError("Impossible de supprimer ce lien. Réessaie.");
      }
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      {fenetre}
      <Button variant="ghostDanger" taille="petit"
        type="button"
        onClick={supprimer}
        disabled={pending}
        aria-label="Supprimer ce lien"
      >
        {pending ? "Suppression..." : "Suppr."}
      </Button>
      {error && <span role="alert" className="max-w-56 text-right text-xs text-danger">{error}</span>}
    </div>
  );
}
