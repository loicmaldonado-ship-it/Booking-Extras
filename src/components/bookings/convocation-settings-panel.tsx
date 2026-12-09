"use client";

import { useActionState, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Modale } from "@/components/ui/modale";
import { Input } from "@/components/ui/field";
import { PiecesJointes } from "@/components/pieces/pieces-jointes";
import type { PieceJointe } from "@/lib/pieces/types";
import { updateConvocationSettings } from "@/lib/bookings/actions";
import {
  DEFAULT_CONVOCATION_PRECISIONS,
  DEFAULT_CONVOCATION_HMC,
  DEFAULT_CONVOCATION_COMMENTAIRES,
} from "@/lib/bookings/convocation";
import { LibelleEnvoi, useEtatEnregistrement } from "@/components/ui/libelle-envoi";

const FIELDS = [
  { name: "convocation_precisions", label: "Précisions", placeholder: DEFAULT_CONVOCATION_PRECISIONS },
  { name: "convocation_hmc", label: "HMC (habillage, maquillage, coiffure)", placeholder: DEFAULT_CONVOCATION_HMC },
  { name: "convocation_accessoires", label: "Accessoires", placeholder: "Accessoires à prévoir (optionnel)" },
  { name: "convocation_commentaires", label: "Commentaires", placeholder: DEFAULT_CONVOCATION_COMMENTAIRES },
] as const;

export function ConvocationSettingsPanel({
  journeeId,
  pieces,
  lieu,
  projetLieu,
  precisions,
  hmc,
  accessoires,
  commentaires,
}: {
  journeeId: string;
  pieces: PieceJointe[];
  lieu: string | null;
  projetLieu: string | null;
  precisions: string | null;
  hmc: string | null;
  accessoires: string | null;
  commentaires: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(updateConvocationSettings.bind(null, journeeId), undefined);
  const enregistrement = useEtatEnregistrement(state, pending);

  const values: Record<string, string | null> = {
    convocation_precisions: precisions,
    convocation_hmc: hmc,
    convocation_accessoires: accessoires,
    convocation_commentaires: commentaires,
  };

  const customized = pieces.length > 0 || (lieu && lieu.trim()) || Object.values(values).some((v) => v && v.trim());

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold">
          ✉️ Message de convocation{" "}
          <span className="text-xs font-normal text-text-muted">
            {customized ? "— personnalisé pour cette journée" : "— texte par défaut"}
          </span>
        </span>
        <Button type="button" variant="secondary" taille="petit" onClick={() => setOpen(true)}>
          ⚙ Calibrer la convocation
        </Button>
      </div>

      {open && (
        <Modale titre="⚙ Calibrer la convocation" sousTitre="Pour toutes les convocations de cette journée" onClose={() => setOpen(false)} bloquee={pending}>
        <form action={formAction} onInput={enregistrement.surModification} className="flex flex-col gap-3">
          <p className="text-xs text-text-muted">
            Laisse un champ vide pour garder le texte par défaut (affiché en filigrane). Ces réglages s&apos;appliquent
            à toutes les convocations envoyées pour cette journée.
          </p>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-text-muted">
              Lieu de rendez-vous (remplace le lieu du projet pour cette journée)
            </label>
            <Input
              name="lieu"
              defaultValue={lieu ?? ""}
              placeholder={projetLieu ? `Lieu du projet : ${projetLieu}` : "Adresse de la salle figu / du rendez-vous"}
              disabled={pending}
            />
          </div>
          {FIELDS.map((f) => (
            <div key={f.name} className="flex flex-col gap-1">
              <label className="text-xs font-medium text-text-muted">{f.label}</label>
              <textarea
                name={f.name}
                defaultValue={values[f.name] ?? ""}
                placeholder={f.placeholder}
                disabled={pending}
                rows={f.name === "convocation_accessoires" ? 2 : 3}
                className="w-full rounded-lg border border-border bg-ink px-3 py-2 text-sm outline-none focus:border-coral disabled:opacity-60"
              />
            </div>
          ))}
          {state?.error && <p className="text-xs text-danger">{state.error}</p>}
          <div className="flex justify-end">
            <Button type="submit" variant="secondary" disabled={pending}>
              <LibelleEnvoi etat={enregistrement.etat} enCours="Enregistrement" envoye="Enregistré">Enregistrer</LibelleEnvoi>
            </Button>
          </div>
        </form>
        <PiecesJointes
          cible={{ journee: journeeId }}
          pieces={pieces}
          aide="Ex. moodboard costumes, plan d'accès : joints à chaque convocation de cette journée (en lien pour les textos)."
        />
        </Modale>
      )}
    </Card>
  );
}
