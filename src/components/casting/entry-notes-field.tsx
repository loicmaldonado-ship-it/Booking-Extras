"use client";

import { useState, useTransition } from "react";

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

  function save() {
    if (value === (initialValue ?? "")) return;
    startTransition(async () => {
      const result = await onSave(value);
      setError(result.error ?? null);
      if (!result.error) setEnregistre((n) => n + 1);
    });
  }

  return (
    <div className="flex flex-col gap-0.5">
      <textarea
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={save}
        rows={2}
        placeholder="Notes (spécificités...)"
        className="w-full resize-none rounded-lg border border-border bg-ink px-2 py-1.5 text-xs outline-none focus:border-coral"
      />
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
