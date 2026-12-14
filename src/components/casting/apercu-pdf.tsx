"use client";

import { useEffect, useState } from "react";
import { Modale } from "@/components/ui/modale";
import { cn } from "@/lib/cn";
import { PagesPdf } from "@/components/casting/pages-pdf";

// Aperçu d'un PDF dans une fenêtre, pour vérifier ce qu'on envoie avant de l'envoyer.
// Le fichier est lu sous forme de blob local : aucune adresse publique, rien n'est envoyé nulle part, et la fenêtre
// reste dans la page (le site interdit d'être affiché dans un cadre extérieur, pas un blob de la page).
// Les pages sont dessinées par pdf.js (PagesPdf) : l'afficheur PDF du navigateur restait blanc dans le cadre sur
// certains navigateurs. Il ne sert plus qu'en secours, si pdf.js n'arrive pas à lire le fichier.
export type SourcePdf = { url: string } | { fichier: File };

export function ApercuPdf({
  source,
  titre,
  sousTitre = "Aperçu du fichier tel qu'il sera envoyé.",
  onClose,
}: {
  source: SourcePdf;
  titre: string;
  sousTitre?: string;
  onClose: () => void;
}) {
  const [pdf, setPdf] = useState<{ blob: Blob; url: string } | null>(null);
  const [secours, setSecours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const cle = "url" in source ? source.url : source.fichier;

  useEffect(() => {
    let annule = false;
    let cree: string | null = null;
    async function charger() {
      try {
        let blob: Blob;
        if ("fichier" in source) {
          blob = source.fichier;
        } else {
          const res = await fetch(source.url, { credentials: "same-origin" });
          if (!res.ok) throw new Error("introuvable");
          blob = await res.blob();
        }
        // Type forcé : l'afficheur PDF du navigateur ne s'ouvre pas sur un blob sans type.
        const pdfType = blob.type === "application/pdf" ? blob : new Blob([blob], { type: "application/pdf" });
        cree = URL.createObjectURL(pdfType);
        if (!annule) {
          setSecours(false);
          setPdf({ blob: pdfType, url: cree });
        }
      } catch {
        if (!annule) setErreur("Impossible d'afficher ce PDF. Réessaie, ou télécharge-le pour le lire.");
      }
    }
    void charger();
    return () => {
      annule = true;
      if (cree) URL.revokeObjectURL(cree);
    };
    // `source` change d'identité à chaque rendu parent : seule la cible compte.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cle]);

  return (
    <Modale titre={titre} sousTitre={sousTitre} onClose={onClose} large>
      {erreur ? (
        <p role="alert" className="text-sm text-danger">
          {erreur}
        </p>
      ) : !pdf ? (
        <p className="text-sm text-text-muted">Chargement…</p>
      ) : (
        <>
          {secours ? (
            <iframe src={pdf.url} title={titre} className="h-[70vh] w-full rounded-lg border border-border bg-white" />
          ) : (
            <PagesPdf blob={pdf.blob} titre={titre} onEchec={() => setSecours(true)} />
          )}
          <a
            href={pdf.url}
            target="_blank"
            rel="noreferrer"
            className="self-start rounded-full border-2 border-border-strong px-3 py-1 text-xs font-semibold hover:border-coral"
          >
            Ouvrir dans un nouvel onglet
          </a>
        </>
      )}
    </Modale>
  );
}

// Bouton « Aperçu » qui ouvre la fenêtre.
export function BoutonApercuPdf({
  source,
  titre,
  label = "Aperçu",
  className,
}: {
  source: SourcePdf;
  titre: string;
  label?: string;
  className?: string;
}) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOuvert(true)}
        aria-label={`${label} de ${titre}`}
        className={cn("rounded-full border-2 border-border-strong px-3 py-1 text-xs font-semibold hover:border-coral", className)}
      >
        👁️ {label}
      </button>
      {ouvert && <ApercuPdf source={source} titre={titre} onClose={() => setOuvert(false)} />}
    </>
  );
}
