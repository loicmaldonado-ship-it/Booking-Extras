"use client";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Modale } from "@/components/ui/modale";
import { ApercuPdf } from "@/components/casting/apercu-pdf";
import { apercuPieceEquipe, apercuPieceProduction } from "@/lib/minors/apercu-actions";

// « 👁️ Aperçu » d'une pièce déposée : la photo ou le PDF s'ouvre dans une fenêtre, sans rien télécharger, pour
// vérifier d'un coup d'œil que le document est le bon et qu'il est lisible. Même bouton pour l'équipe et la production.
export function ApercuPiece({ dossierId, documentId, token, cle, titre }: { dossierId: string; titre: string } & ({ documentId: string; token?: undefined; cle?: undefined } | { token: string; cle: string; documentId?: undefined })) {
  const [piece, setPiece] = useState<{ url: string; mime: string; nom: string } | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [charge, charger] = useTransition();
  const ouvrir = () => charger(async () => {
    setErreur(null);
    const res = token ? await apercuPieceProduction(token, dossierId, cle) : await apercuPieceEquipe(dossierId, documentId!);
    if (res.url) setPiece({ url: res.url, mime: res.mime ?? "", nom: res.nom ?? titre }); else setErreur(res.error ?? "Aperçu indisponible.");
  });
  return <>
    <Button type="button" variant="secondary" taille="petit" className="self-start" disabled={charge} onClick={ouvrir}>{charge ? "Ouverture…" : "👁️ Aperçu"}</Button>
    {erreur && <p role="alert" className="text-sm font-semibold">⚠️ {erreur}</p>}
    {piece && (piece.mime === "application/pdf"
      ? <ApercuPdf source={{ url: piece.url }} titre={titre} sousTitre={piece.nom} onClose={() => setPiece(null)} />
      : <Modale titre={titre} sousTitre={piece.nom} onClose={() => setPiece(null)} large>
          {/* eslint-disable-next-line @next/next/no-img-element -- adresse signée d'une minute : pas d'optimisation ni de cache */}
          <img src={piece.url} alt={`${titre} — ${piece.nom}`} referrerPolicy="no-referrer" className="max-h-[75vh] w-full rounded-lg border border-border bg-white object-contain" />
        </Modale>)}
  </>;
}
