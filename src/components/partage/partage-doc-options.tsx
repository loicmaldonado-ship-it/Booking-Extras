"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { updateDocOption } from "@/lib/partage/actions";
import type { OptionsDoc, TypeLienDoc } from "@/lib/partage/data";
import { cn } from "@/lib/cn";

type Ligne = { cle: keyof OptionsDoc; libelle: string };

const INFOS: Record<TypeLienDoc, Ligne[]> = {
  documents: [
    { cle: "contacts", libelle: "Téléphone et email" },
    { cle: "age", libelle: "Âge" },
    { cle: "ville", libelle: "Ville" },
    { cle: "autresDates", libelle: "Autres dates bookées sur ce projet" },
  ],
  essayages: [
    { cle: "contacts", libelle: "Téléphone et email" },
    { cle: "age", libelle: "Âge" },
    { cle: "ville", libelle: "Ville" },
    { cle: "autresDates", libelle: "Dates de tournage sur ce projet" },
    { cle: "notes", libelle: "Notes des essayages" },
  ],
  // Lien des propositions de tenues : seul le contact des personnes se règle.
  tenues: [{ cle: "contacts", libelle: "Téléphone et email" }],
  costume: [
    { cle: "contacts", libelle: "Téléphone et email (fiches, essayages et propositions de tenues)" },
    { cle: "age", libelle: "Âge" },
    { cle: "ville", libelle: "Ville" },
    { cle: "autresDates", libelle: "Autres dates de tournage sur ce projet" },
    { cle: "notes", libelle: "Notes des essayages" },
  ],
};

const DESTINATAIRE: Record<TypeLienDoc, string> = {
  documents: "aux personnes qui ouvrent ce lien",
  essayages: "à l'équipe costume",
  costume: "à l'équipe costume",
  tenues: "à l'équipe costume",
};

// Réglages d'un lien Documents ou Essayages, sur le modèle du lien réal : ce qui est montré (le nom, les photos et
// les mensurations le sont toujours) et ce que les visiteurs peuvent faire. Chaque case s'applique tout de suite.
export function PartageDocOptions({ projetId, type, options }: { projetId: string; type: TypeLienDoc; options: OptionsDoc }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);

  function changer(cle: keyof OptionsDoc, valeur: boolean) {
    setErreur(null);
    startTransition(async () => {
      try {
        await updateDocOption(projetId, type, cle, valeur);
        router.refresh();
      } catch {
        setErreur("Le réglage n'a pas été enregistré. Réessaie.");
      }
    });
  }

  const case_ = ({ cle, libelle }: Ligne) => (
    <label key={cle} className={cn("flex items-center gap-2 text-xs font-medium", pending && "opacity-60")}>
      <input
        type="checkbox"
        checked={options[cle]}
        disabled={pending}
        onChange={(e) => changer(cle, e.target.checked)}
        className="h-4 w-4 rounded border-border accent-turquoise"
      />
      {libelle}
    </label>
  );

  return (
    <div className="flex flex-col gap-3 border-t border-border pt-2">
      <div className="flex flex-col gap-1.5">
        <span className="text-xs text-text-muted">
          Infos montrées {DESTINATAIRE[type]} ({type === "tenues" ? "nom et photos de tenues toujours" : "nom, photos et mensurations toujours"}) :
        </span>
        <div className="flex flex-wrap gap-x-4 gap-y-1.5">{INFOS[type].map(case_)}</div>
      </div>
      {type !== "tenues" && (
      <div className="flex flex-col gap-1.5">
        <span className="text-xs text-text-muted">Ce que les visiteurs peuvent faire :</span>
        <div className="flex flex-col">
          {case_({ cle: "commentairesProfil", libelle: "Commentaires par profil" })}
          <span className="ml-6 text-[11px] text-text-muted">
            Sous chaque fiche, un mot sur ce profil précis. Tu le reçois dans la cloche et tu le retrouves ici, dans le suivi du lien.
          </span>
        </div>
      </div>
      )}
      {erreur && <p role="alert" className="text-xs font-semibold text-danger">{erreur}</p>}
    </div>
  );
}
