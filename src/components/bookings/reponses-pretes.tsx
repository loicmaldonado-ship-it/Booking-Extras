"use client";

import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";
import { enregistrerReponsesPretes, lireReponsesPretes } from "@/lib/bookings/reponses-pretes-actions";
import { PHRASES_MAX, PHRASE_LONGUEUR_MAX } from "@/lib/bookings/reponses-pretes-regles";

// Phrases toutes prêtes sous un message reçu : un clic écrit la phrase dans la réponse, on relit, puis on envoie.
// Chaque membre de l'équipe a les siennes ; elles se modifient directement dans les champs.
export function ReponsesPretes({ onChoisir, disabled }: { onChoisir: (phrase: string) => void; disabled: boolean }) {
  const [phrases, setPhrases] = useState<string[] | null>(null);
  const [champs, setChamps] = useState<string[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();

  useEffect(() => {
    let actif = true;
    lireReponsesPretes()
      .then((p) => actif && setPhrases(p))
      .catch(() => actif && setPhrases([]));
    return () => {
      actif = false;
    };
  }, []);

  if (!phrases) return null;

  function enregistrer() {
    setErreur(null);
    demarrer(async () => {
      const res = await enregistrerReponsesPretes(champs ?? []);
      if (res.error || !res.phrases) setErreur(res.error ?? "Réessaie.");
      else {
        setPhrases(res.phrases);
        setChamps(null);
      }
    });
  }

  if (champs) {
    return (
      <div className="flex flex-col gap-2 rounded-xl border border-border-strong bg-ink-raised p-3">
        <p className="text-sm font-semibold text-text">Tes phrases toutes prêtes</p>
        {champs.map((c, i) => (
          <Textarea
            key={i}
            aria-label={i === champs.length - 1 && !c ? "Nouvelle phrase" : `Phrase ${i + 1}`}
            value={c}
            rows={2}
            maxLength={PHRASE_LONGUEUR_MAX}
            placeholder="Écris une nouvelle phrase…"
            className="min-h-12"
            onChange={(e) => {
              const suite = champs.map((x, j) => (j === i ? e.target.value : x));
              // Toujours un champ vide à la fin pour en ajouter une.
              if (suite[suite.length - 1].trim() && suite.length < PHRASES_MAX) suite.push("");
              setChamps(suite);
            }}
          />
        ))}
        <p className="text-xs text-text-muted">Vide un champ pour enlever la phrase. Elles ne sont visibles que par toi.</p>
        {erreur && (
          <p role="alert" className="text-sm text-danger">
            {erreur}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="button" taille="petit" disabled={enCours} onClick={enregistrer}>
            {enCours ? "Enregistrement…" : "Enregistrer mes phrases"}
          </Button>
          <Button type="button" variant="ghost" taille="petit" disabled={enCours} onClick={() => setChamps(null)}>
            Annuler
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Réponses toutes prêtes">
      {phrases.map((p) => (
        <button
          key={p}
          type="button"
          disabled={disabled}
          onClick={() => onChoisir(p)}
          className="max-w-full rounded-xl border border-border-strong bg-ink px-3 py-1.5 text-left text-xs font-semibold text-text hover:border-text disabled:opacity-60"
        >
          {p}
        </button>
      ))}
      <Button type="button" variant="ghost" taille="petit" disabled={disabled} onClick={() => setChamps(phrases.length < PHRASES_MAX ? [...phrases, ""] : phrases)}>
        ✏️ Changer mes phrases
      </Button>
    </div>
  );
}
