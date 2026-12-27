"use client";

import { useConfirmation } from "@/components/ui/confirmation";
import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { addAnnonceQuestion, removeAnnonceQuestion, setQuestionPrecision } from "@/lib/annonces/questions";
import type { AnnonceQuestion, QuestionTemplate } from "@/lib/annonces/questions";

export function QuestionsManager({
  annonceId,
  questions,
  templates,
}: {
  annonceId: string;
  questions: AnnonceQuestion[];
  templates: QuestionTemplate[];
}) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(addAnnonceQuestion.bind(null, annonceId), undefined);
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const precisionRef = useRef<HTMLInputElement>(null);
  const [hasLabel, setHasLabel] = useState(false);
  // Type de réponse de la question à ajouter : Oui / Non (avec précision possible) ou réponse écrite.
  const [ouverte, setOuverte] = useState(false);
  const [erreurPrecision, setErreurPrecision] = useState<string | null>(null);
  const [enCours, setEnCours] = useState<string | null>(null);

  useEffect(() => {
    if (state?.success) formRef.current?.reset();
  }, [state]);

  const usedLabels = new Set(questions.map((q) => q.label));
  const availableTemplates = templates.filter((t) => !usedLabels.has(t.label));

  function quickAdd(templateLabel: string, avecPrecision: boolean, estOuverte: boolean) {
    if (inputRef.current) {
      inputRef.current.value = templateLabel;
      inputRef.current.focus();
    }
    setOuverte(estOuverte);
    if (precisionRef.current) precisionRef.current.checked = !estOuverte && avecPrecision;
    setHasLabel(true);
  }

  function basculerPrecision(q: AnnonceQuestion) {
    setErreurPrecision(null);
    setEnCours(q.id);
    setQuestionPrecision(q.id, annonceId, !q.avec_precision).then((res) => {
      setEnCours(null);
      if (res?.error) setErreurPrecision(res.error);
      else router.refresh();
    });
  }

  const { confirmer, fenetre } = useConfirmation();

  async function removeQuestion(id: string) {
    if (!(await confirmer({ titre: "Supprimer cette question de l'annonce ?", efface: `efface-${id}` }))) return;
    removeAnnonceQuestion(id, annonceId).then(() => router.refresh());
  }

  return (
    <div className="flex flex-col gap-3">
      {fenetre}
      {questions.length > 0 && (
        <div className="flex flex-col gap-2">
          {questions.map((q) => (
            <div
              key={q.id}
              id={`efface-${q.id}`}
              className="flex items-center justify-between gap-2 rounded-lg border border-border bg-ink px-3 py-2 text-sm"
            >
              <span className="min-w-0 flex-1">
                {q.label}
                {q.ouverte ? (
                  <span className="ml-2 text-xs text-text-muted">· ✍️ réponse écrite</span>
                ) : (
                  q.avec_precision && <span className="ml-2 text-xs text-text-muted">· si oui, « Précise : … »</span>
                )}
              </span>
              {!q.ouverte && (
              <button
                type="button"
                disabled={enCours === q.id}
                onClick={() => basculerPrecision(q)}
                className="shrink-0 rounded-full border border-border-strong px-2.5 py-0.5 text-xs font-medium disabled:opacity-50"
                title={q.avec_precision ? "Ne plus demander de précision" : "Demander de préciser quand la réponse est oui"}
              >
                {q.avec_precision ? "✍️ Précision demandée" : "+ Demander de préciser"}
              </button>
              )}
              <Button variant="ghost" taille="icone"
                type="button"
                onClick={() => removeQuestion(q.id)}
                title="Supprimer cette question"
              >
                ×
              </Button>
            </div>
          ))}
        </div>
      )}

      {availableTemplates.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-text-muted">Modèles :</span>
          {availableTemplates.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => quickAdd(t.label, t.avec_precision || demandeUnePrecision(t.label), t.ouverte)}
              className="rounded-full border border-border-strong px-3 py-1 text-xs font-medium text-text hover:border-coral/60 hover:text-text"
            >
              + {t.label}
            </button>
          ))}
        </div>
      )}

      <form
        ref={formRef}
        action={formAction}
        onReset={() => {
          setHasLabel(false);
          setOuverte(false);
        }}
        className="flex flex-col gap-2"
      >
        <div className="flex gap-3">
        <input
          ref={inputRef}
          name="label"
          onInput={(e) => setHasLabel(e.currentTarget.value.trim().length > 0)}
          placeholder="Ex. Possédez-vous un vélo ?"
          aria-label="Nouvelle question pour les candidat·es"
          disabled={pending}
          className="min-w-0 flex-1 rounded-lg border border-border bg-ink px-3 py-2 text-sm outline-none focus:border-coral disabled:opacity-60"
        />
        <Button type="submit" variant="secondary" disabled={pending || !hasLabel}>
          {pending ? "Ajout..." : "Ajouter"}
        </Button>
        </div>
        <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <legend className="sr-only">Type de réponse</legend>
          <span className="font-medium">Réponse :</span>
          <label className="flex items-center gap-1.5">
            <input type="radio" name="type_reponse" value="oui_non" checked={!ouverte} onChange={() => setOuverte(false)} className="accent-coral" />
            Oui / Non
          </label>
          <label className="flex items-center gap-1.5">
            <input type="radio" name="type_reponse" value="ouverte" checked={ouverte} onChange={() => setOuverte(true)} className="accent-coral" />
            ✍️ Réponse écrite (ex. « De la part de qui viens-tu ? »)
          </label>
        </fieldset>
        {!ouverte && (
          <label className="flex items-center gap-2 text-sm">
            <input ref={precisionRef} type="checkbox" name="avec_precision" className="h-4 w-4 rounded border-border accent-coral" />
            Si la réponse est oui, demander de préciser (ex. « Parles-tu une autre langue ? » → « wolof »)
          </label>
        )}
      </form>
      {erreurPrecision && <p className="text-sm text-danger">{erreurPrecision}</p>}
      {state?.error && <p className="text-sm text-danger">{state.error}</p>}
    </div>
  );
}

// « Parlez-vous une langue étrangère ? Laquelle ? », « Savez-vous danser ? Quel style ? » : une deuxième question après
// la première appelle une précision — la case est cochée d'avance (modifiable avant d'ajouter).
function demandeUnePrecision(label: string): boolean {
  return /\?\s*\S.*\?\s*$/.test(label.trim());
}
