"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { inviterACreerSonCompte } from "@/lib/figurants/actions";

// « ✉️ Inviter à créer son compte » : la personne reçoit le lien « Crée ton compte » et complète elle-même sa fiche
// (Loïc, 22/12/2026). Le résultat s'affiche sous le bouton, jamais en bandeau flottant.
export function InviterCompteButton({ figurantId, dejaInvite = false }: { figurantId: string; dejaInvite?: boolean }) {
  const [pending, startTransition] = useTransition();
  const [resultat, setResultat] = useState<{ error?: string; message?: string } | null>(null);

  function inviter() {
    setResultat(null);
    startTransition(async () => setResultat(await inviterACreerSonCompte(figurantId)));
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <Button type="button" variant="secondary" disabled={pending} onClick={inviter}>
        {pending ? "Envoi..." : dejaInvite ? "✉️ Renvoyer l'invitation à créer son compte" : "✉️ Inviter à créer son compte"}
      </Button>
      {resultat?.message && <p className="text-sm text-text">✓ {resultat.message}</p>}
      {resultat?.error && <p className="text-sm text-danger">{resultat.error}</p>}
    </div>
  );
}
