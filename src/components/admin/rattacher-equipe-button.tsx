"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useConfirmation } from "@/components/ui/confirmation";
import { rattacherAMonEquipe } from "@/lib/admin/actions";

export function RattacherEquipeButton({ chefId, nom, dansMonEquipe }: { chefId: string; nom: string; dansMonEquipe: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  const { confirmer, fenetre } = useConfirmation();

  async function basculer() {
    const demande = dansMonEquipe
      ? {
          titre: `Retirer ${nom} de ton équipe ?`,
          detail: "Elle ne verra plus votre répertoire d'agents, vos comédien·nes privé·es ni vos modèles de messages.",
          bouton: "Oui, retirer",
        }
      : {
          titre: `Rattacher ${nom} à ton équipe ?`,
          detail:
            "Elle verra et pourra modifier votre répertoire d'agents, vos comédien·nes privé·es et vos modèles de messages. Ce qu'elle avait dans sa propre équipe (comédien·nes privé·es, agents, modèles) rejoint la vôtre.",
          bouton: "Oui, rattacher",
        };
    if (!(await confirmer({ ...demande, reversible: true }))) return;
    startTransition(async () => {
      const r = await rattacherAMonEquipe(chefId, !dansMonEquipe);
      setErreur(r.error ?? null);
      router.refresh();
    });
  }

  return (
    <>
      <Button type="button" variant={dansMonEquipe ? "ghost" : "secondary"} className="border border-border-strong" disabled={pending} onClick={basculer}>
        {pending ? "..." : dansMonEquipe ? "Retirer de mon équipe" : "Rattacher à mon équipe"}
      </Button>
      {erreur && <span className="text-sm text-danger">{erreur}</span>}
      {fenetre}
    </>
  );
}
