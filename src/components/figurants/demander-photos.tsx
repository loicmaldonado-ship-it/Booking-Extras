"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Modale } from "@/components/ui/modale";
import { demanderNouvellesPhotos } from "@/lib/figurants/photos-demande-actions";
import { DELAI_ENTRE_DEMANDES_JOURS, mailDemandePhotos } from "@/lib/figurants/photos-fraicheur-regles";

// Photos à rafraîchir (30/12/2026) : bouton du bloc « Photos » de la fiche. La fenêtre montre le mail avant l'envoi.
// Demande faite il y a moins de 30 jours : le bouton disparaît (la fiche écrit la date de la demande), mais la fenêtre
// ouverte reste, pour montrer le résultat de l'envoi.
export function DemanderPhotos({
  figurantId,
  prenom,
  nom,
  anciennes,
  dejaDemandees,
}: {
  figurantId: string;
  prenom: string;
  nom: string;
  anciennes: boolean;
  dejaDemandees: boolean;
}) {
  const [ouverte, setOuverte] = useState(false);
  const [enCours, demarrer] = useTransition();
  const [bilan, setBilan] = useState<{ error?: string; message?: string } | null>(null);
  const apercu = mailDemandePhotos(prenom, "(lien vers son espace)", anciennes, true);

  function envoyer() {
    demarrer(async () => setBilan(await demanderNouvellesPhotos(figurantId)));
  }

  if (dejaDemandees && !ouverte) return null;

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        onClick={() => {
          setBilan(null);
          setOuverte(true);
        }}
      >
        📷 Demander de nouvelles photos
      </Button>
      {ouverte && (
        <Modale titre="📷 Demander de nouvelles photos" sousTitre={nom} onClose={() => setOuverte(false)}>
          <div className="flex flex-col gap-3">
            <p className="text-sm text-text">
              Ce mail part de l&apos;adresse du site. Si la personne n&apos;a pas encore de compte, elle reçoit à la place
              le lien pour le créer. Pas plus d&apos;une demande tous les {DELAI_ENTRE_DEMANDES_JOURS} jours.
            </p>
            <div className="rounded-xl border border-border-strong bg-ink p-3">
              <p className="text-sm font-bold text-text">{apercu.sujet}</p>
              <p className="mt-2 whitespace-pre-wrap text-sm text-text">{apercu.corps}</p>
            </div>
            {bilan && (
              <p role={bilan.error ? "alert" : "status"} className="text-sm font-semibold text-text">
                {bilan.error ? `⚠️ ${bilan.error}` : `✓ ${bilan.message}`}
              </p>
            )}
            {!bilan?.message && (
              <div>
                <Button type="button" disabled={enCours} onClick={envoyer}>
                  {enCours ? "Envoi en cours…" : "📷 Envoyer la demande"}
                </Button>
              </div>
            )}
          </div>
        </Modale>
      )}
    </>
  );
}
