"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { Modale } from "@/components/ui/modale";
import { cn } from "@/lib/cn";
import { updateTemplate, deleteTemplate, copierModeleDeBase } from "@/lib/templates/actions";
import { messageLong } from "@/lib/templates/recherche";
import type { MessageTemplate } from "@/lib/templates/types";
import { PiecesJointes } from "@/components/pieces/pieces-jointes";
import type { PieceJointe } from "@/lib/pieces/types";

const CARTE = "carte-cascade flex flex-col gap-3 rounded-2xl border-2 border-border-strong bg-ink p-5 shadow-sm";

// Corps du message : replié s'il est long, avec un bouton pour tout voir.
function CorpsMessage({ corps }: { corps: string }) {
  const long = messageLong(corps);
  const [ouvert, setOuvert] = useState(false);
  return (
    <div className="flex flex-col items-start gap-2 rounded-xl border border-border bg-ink-raised px-4 py-3">
      <p className={cn("w-full whitespace-pre-wrap break-words text-sm text-text", long && !ouvert && "line-clamp-5")}>{corps}</p>
      {long && (
        <Button type="button" variant="ghost" taille="petit" aria-expanded={ouvert} onClick={() => setOuvert((v) => !v)}>
          {ouvert ? "Réduire" : "Voir tout le message"}
        </Button>
      )}
    </div>
  );
}

function FenetreModifier({ template, onClose }: { template: MessageTemplate; onClose: () => void }) {
  const [state, formAction, submitting] = useActionState(updateTemplate.bind(null, template.id), undefined);

  useEffect(() => {
    async function fermerSiEnregistre() {
      if (state?.success) onClose();
    }
    fermerSiEnregistre();
  }, [state, onClose]);

  return (
    <Modale titre={`Modifier « ${template.nom} »`} onClose={onClose} bloquee={submitting} large>
      <form action={formAction} className="flex flex-col gap-3">
        <Field label="Nom du modèle" required>
          <Input name="nom" required defaultValue={template.nom} />
        </Field>
        <Field label="Sujet" required>
          <Input name="sujet" required defaultValue={template.sujet} />
        </Field>
        <Field label="Corps du message" required>
          <Textarea name="corps" required rows={12} defaultValue={template.corps} />
        </Field>
        {state?.error && (
          <p role="alert" className="text-sm text-danger">
            {state.error}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={submitting}>
            {submitting ? "Enregistrement…" : "Enregistrer"}
          </Button>
          <Button type="button" variant="ghost" disabled={submitting} onClick={onClose}>
            Annuler
          </Button>
        </div>
      </form>
    </Modale>
  );
}

function TemplateRow({ template, pieces, rang }: { template: MessageTemplate; pieces: PieceJointe[]; rang: number }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [aSupprimer, setASupprimer] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function remove() {
    setErreur(null);
    startTransition(async () => {
      const r = await deleteTemplate(template.id);
      if (r && "error" in r && r.error) setErreur(r.error);
      else router.refresh();
    });
  }

  return (
    <article className={CARTE} style={{ "--rang": Math.min(rang, 8) } as React.CSSProperties}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="break-words text-lg font-bold leading-tight text-text">{template.nom}</h3>
          <p className="mt-1 break-words text-sm text-text">
            <span className="text-xs font-semibold uppercase tracking-wide text-text-muted">Sujet · </span>
            {template.sujet}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {aSupprimer ? (
            <>
              <Button type="button" variant="danger" taille="petit" disabled={pending} onClick={remove}>
                {pending ? "Suppression…" : "Confirmer la suppression"}
              </Button>
              <Button type="button" variant="ghost" taille="petit" disabled={pending} onClick={() => setASupprimer(false)}>
                Annuler
              </Button>
            </>
          ) : (
            <>
              <Button type="button" variant="secondary" taille="petit" onClick={() => setEditing(true)}>
                ✎ Modifier
              </Button>
              <Button type="button" variant="ghostDanger" taille="petit" onClick={() => setASupprimer(true)}>
                Supprimer
              </Button>
            </>
          )}
        </div>
      </div>
      {erreur && (
        <p role="alert" className="text-sm text-danger">
          {erreur}
        </p>
      )}
      <CorpsMessage corps={template.corps} />
      <PiecesJointes cible={{ modele: template.id }} pieces={pieces} />
      {editing && <FenetreModifier template={template} onClose={() => setEditing(false)} />}
    </article>
  );
}

// Modèle prêt à l'emploi (commun à toutes les équipes) : lecture seule,
// copiable dans les modèles de l'équipe pour le personnaliser.
function ModeleDeBase({ template, rang }: { template: MessageTemplate; rang: number }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ texte: string; erreur: boolean } | null>(null);

  function copier() {
    setMessage(null);
    startTransition(async () => {
      const res = await copierModeleDeBase(template.id);
      setMessage(res.error ? { texte: res.error, erreur: true } : { texte: "✓ Copié dans « Mes modèles » : tu peux le modifier.", erreur: false });
      if (!res.error) router.refresh();
    });
  }

  return (
    <article className={cn(CARTE, "bg-ink-raised")} style={{ "--rang": Math.min(rang, 8) } as React.CSSProperties}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="break-words text-lg font-bold leading-tight text-text">⭐ {template.nom}</h3>
          <p className="mt-1 break-words text-sm text-text">
            <span className="text-xs font-semibold uppercase tracking-wide text-text-muted">Sujet · </span>
            {template.sujet}
          </p>
        </div>
        <Button type="button" variant="secondary" taille="petit" disabled={pending} onClick={copier} className="shrink-0">
          {pending ? "Copie…" : "＋ Copier dans mes modèles"}
        </Button>
      </div>
      <CorpsMessage corps={template.corps} />
      {message && (
        <p role={message.erreur ? "alert" : "status"} className={cn("text-sm font-semibold", message.erreur ? "text-danger" : "text-turquoise")}>
          {message.texte}
        </p>
      )}
    </article>
  );
}

export function ModelesDeBaseList({ templates }: { templates: MessageTemplate[] }) {
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      {templates.map((t, i) => (
        <ModeleDeBase key={t.id} template={t} rang={i} />
      ))}
    </div>
  );
}

export function TemplatesList({ templates, pieces = {} }: { templates: MessageTemplate[]; pieces?: Record<string, PieceJointe[]> }) {
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      {templates.map((t, i) => (
        <TemplateRow key={t.id} template={t} pieces={pieces[t.id] ?? []} rang={i} />
      ))}
    </div>
  );
}
