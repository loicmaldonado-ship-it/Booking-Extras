"use client";

import { useRef, useState, useTransition } from "react";
import { BOUTON_DICTEE_DISCRET, BoutonDictee, ZONE_DICTEE_DISCRETE } from "@/components/ui/dictee";
import { cn } from "@/lib/cn";
import { ajouterDictee } from "@/lib/dictee/dictee-regles";

// Champ notes compact, partagé entre les cartes de casting (rôles
// selftape/présentiel) et de casting présentiel — sauvegarde à la perte de
// focus, pas besoin d'un bouton dédié pour un texte aussi court.
export function EntryNotesField({
  initialValue,
  onSave,
}: {
  initialValue: string | null;
  onSave: (value: string) => Promise<{ error?: string }>;
}) {
  const [value, setValue] = useState(initialValue ?? "");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  // Nombre d'enregistrements réussis : chaque nouveau fait rejouer « ✓ Enregistré » (sixième série d'animations).
  const [enregistre, setEnregistre] = useState(0);

  // Le texte du moment, lisible depuis la dictée (qui arrive hors du rendu).
  const texte = useRef(value);
  function ecrire(v: string) {
    texte.current = v;
    setValue(v);
  }

  function save() {
    const aEnregistrer = texte.current;
    if (aEnregistrer === (initialValue ?? "")) return;
    startTransition(async () => {
      const result = await onSave(aEnregistrer);
      setError(result.error ?? null);
      if (!result.error) setEnregistre((n) => n + 1);
    });
  }

  return (
    <div className={cn("flex flex-col gap-0.5", ZONE_DICTEE_DISCRETE)}>
      <textarea
        value={value}
        onChange={(e) => ecrire(e.target.value)}
        onBlur={save}
        rows={2}
        placeholder="Notes (spécificités...)"
        className="w-full resize-none rounded-lg border border-border bg-ink px-2 py-1.5 text-xs outline-none focus:border-coral"
      />
      {/* 🎤 Dicter : visible quand on est dans le champ ; la note s'enregistre quand la dictée s'arrête. */}
      <BoutonDictee className={BOUTON_DICTEE_DISCRET} onTexte={(t) => ecrire(ajouterDictee(texte.current, t))} onFin={save} />
      {error && <span role="alert" className="text-[10px] text-danger">{error}</span>}
      {pending && <span className="text-[10px] text-text-muted">Enregistrement...</span>}
      {!pending && !error && enregistre > 0 && (
        <span key={enregistre} role="status" className="champ-enregistre text-[10px] font-semibold text-text">
          ✓ Enregistré
        </span>
      )}
    </div>
  );
}
