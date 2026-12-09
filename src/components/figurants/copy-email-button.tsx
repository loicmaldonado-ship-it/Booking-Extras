"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { LibelleEnvoi } from "@/components/ui/libelle-envoi";
// Mail (Mac) n'a pas d'URL publique pour ouvrir une recherche pré-remplie —
// on copie donc l'adresse pour un collage manuel dans la recherche Mail.
export function CopyEmailButton({ email }: { email: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(email);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = email;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      try {
        document.execCommand("copy");
      } catch {
        // Aucun mécanisme de copie disponible dans ce navigateur.
      }
      document.body.removeChild(textarea);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <Button variant="ghost" taille="petit"
      type="button"
      onClick={copy}
      title="Copier pour coller dans la recherche Mail"
    >
      <LibelleEnvoi etat={copied ? "envoye" : "pret"} envoye="Copié">Copier (pour Mail)</LibelleEnvoi>
    </Button>
  );
}
