"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { LibelleEnvoi } from "@/components/ui/libelle-envoi";

export function CopyAnnonceText({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  return (
    <Button
      type="button"
      variant="secondary"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
    >
      <LibelleEnvoi etat={copied ? "envoye" : "pret"} envoye="Copié">Copier l&apos;annonce</LibelleEnvoi>
    </Button>
  );
}
