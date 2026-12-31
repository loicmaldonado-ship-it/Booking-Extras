"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { LibelleEnvoi } from "@/components/ui/libelle-envoi";
import { envoyerEssai } from "@/lib/messages/essai-actions";

// Ce qui remplace un lien propre à la personne : ouvert depuis l'essai, le vrai répondrait à sa place.
export const LIEN_PERSONNEL = "(son lien personnel)";

type Message = { sujet: string; corps: string; html?: string };

// « ✉️ M'envoyer un essai » : le message de `pour`, reçu dans sa propre boîte avant l'envoi à tout le monde.
export function BoutonEssai({
  projetId,
  pour,
  message,
  pieceIds,
  roleId,
  disabled,
}: {
  projetId: string | null;
  // « Prénom NOM » de la personne dont on reçoit la version.
  pour: string | null;
  // Construit au clic, avec les variables déjà remplacées. null : rien à envoyer.
  message: () => Message | null;
  pieceIds?: string[];
  roleId?: string;
  disabled?: boolean;
}) {
  const [pending, demarrer] = useTransition();
  const [resultat, setResultat] = useState<{ erreur?: string; texte?: string } | null>(null);

  function envoyer() {
    const m = message();
    if (!m) return;
    setResultat(null);
    demarrer(async () => {
      try {
        const r = await envoyerEssai({ projetId, ...m, pieceIds, roleId });
        setResultat(r.error ? { erreur: r.error } : { texte: `✓ Essai envoyé à ${r.email}${pour ? `, version de ${pour}` : ""}` });
      } catch {
        setResultat({ erreur: "La connexion a été coupée : regarde ta boîte avant de recommencer." });
      }
    });
  }

  return (
    <span className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant="secondary"
        taille="petit"
        disabled={disabled || pending || !pour}
        onClick={envoyer}
        title="Reçois ce mail toi-même, avec ses pièces jointes. Personne d'autre ne le reçoit."
      >
        <LibelleEnvoi etat={pending ? "envoi" : "pret"}>✉️ M&apos;envoyer un essai</LibelleEnvoi>
      </Button>
      {resultat?.erreur && <span role="alert" className="text-sm font-medium text-danger">⚠️ {resultat.erreur}</span>}
      {resultat?.texte && <span role="status" className="text-sm font-semibold text-text">{resultat.texte}</span>}
    </span>
  );
}
