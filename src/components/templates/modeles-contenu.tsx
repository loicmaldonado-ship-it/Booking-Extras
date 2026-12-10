"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Modale } from "@/components/ui/modale";
import { TemplateForm } from "@/components/templates/template-form";
import { TemplatesList, ModelesDeBaseList } from "@/components/templates/templates-list";
import { filtrerModeles } from "@/lib/templates/recherche";
import type { MessageTemplate } from "@/lib/templates/types";
import type { PieceJointe } from "@/lib/pieces/types";

// Page Modèles de messages (10/12/2026) : cartes sur deux colonnes, recherche immédiate, création et modification dans
// une fenêtre (le formulaire « Nouveau modèle » occupait tout le haut de la page).
export function ModelesContenu({
  mesModeles,
  modelesDeBase,
  pieces,
}: {
  mesModeles: MessageTemplate[];
  modelesDeBase: MessageTemplate[];
  pieces: Record<string, PieceJointe[]>;
}) {
  const [recherche, setRecherche] = useState("");
  const [nouveau, setNouveau] = useState(false);
  const miens = useMemo(() => filtrerModeles(mesModeles, recherche), [mesModeles, recherche]);
  const deBase = useMemo(() => filtrerModeles(modelesDeBase, recherche), [modelesDeBase, recherche]);
  const filtre = recherche.trim() !== "";

  const titre = (texte: string, n: number, aide: string) => (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b-2 border-border-strong pb-2">
      <h2 className="text-xl font-bold text-text">{texte}</h2>
      <span className="rounded-full bg-text px-2.5 py-0.5 text-xs font-bold text-ink">{n}</span>
      <span className="text-sm text-text-muted">{aide}</span>
    </div>
  );

  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-ink-raised p-4 sm:flex-row sm:items-center">
        <Input
          aria-label="Chercher un modèle"
          placeholder="🔍 Chercher : nom, sujet, mot du message…"
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
          className="sm:max-w-md"
        />
        {filtre && (
          <Button type="button" variant="ghost" taille="petit" onClick={() => setRecherche("")}>
            Tout réafficher
          </Button>
        )}
        <Button type="button" className="sm:ml-auto" onClick={() => setNouveau(true)}>
          ＋ Nouveau modèle
        </Button>
      </div>

      <section className="flex flex-col gap-4" aria-label="Mes modèles">
        {titre("✉️ Mes modèles", miens.length, "ceux de ton équipe, modifiables")}
        {miens.length > 0 ? (
          <TemplatesList templates={miens} pieces={pieces} />
        ) : (
          <p className="rounded-2xl border border-border bg-ink-raised px-5 py-4 text-sm text-text-muted">
            {filtre
              ? "Aucun de tes modèles ne correspond."
              : "Aucun modèle à ton nom pour l’instant : crée-en un, ou pars d’un modèle prêt à l’emploi ci-dessous."}
          </p>
        )}
      </section>

      {modelesDeBase.length > 0 && (
        <section className="flex flex-col gap-4" aria-label="Prêts à l'emploi">
          {titre("⭐ Prêts à l’emploi", deBase.length, "communs à toutes les équipes")}
          <p className="text-sm text-text-muted">
            Disponibles partout où tu envoies un message. Copie-les dans tes modèles pour ajouter ta signature, tes
            horaires ou tes infos pratiques. Les passages entre [crochets] sont à compléter.
          </p>
          {deBase.length > 0 ? (
            <ModelesDeBaseList templates={deBase} />
          ) : (
            <p className="rounded-2xl border border-border bg-ink-raised px-5 py-4 text-sm text-text-muted">Aucun modèle prêt à l’emploi ne correspond.</p>
          )}
        </section>
      )}

      {nouveau && (
        <Modale
          titre="Nouveau modèle"
          sousTitre="{prenom} dans le sujet ou le corps est remplacé par le vrai prénom à l'envoi."
          onClose={() => setNouveau(false)}
          large
        >
          <TemplateForm />
        </Modale>
      )}
    </div>
  );
}
