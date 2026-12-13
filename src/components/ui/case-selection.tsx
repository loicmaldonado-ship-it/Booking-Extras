"use client";

import { cn } from "@/lib/cn";

// Case à cocher posée sur la photo d'une carte (Candidatures, Casting) : contour noir sur fond blanc, bien
// visible même sur une photo claire ou absente. Vide tant qu'elle n'est pas cochée ; cochée, elle passe en noir plein
// avec un carré blanc au centre (différence de remplissage, pas seulement de couleur — Mathieu est daltonien).
// Pas de ✓ : Loïc (06/12/2026) trouvait qu'on aurait dit des profils déjà validés.
export function CaseSelection({
  coche,
  onToggle,
  nom,
  disabled = false,
  className,
  delaiMs = 0,
}: {
  coche: boolean;
  onToggle: () => void;
  nom: string;
  disabled?: boolean;
  className?: string;
  // « Tout cocher » : les cases se cochent l'une après l'autre (cascade).
  delaiMs?: number;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onToggle();
      }}
      aria-pressed={coche}
      data-forme="libre"
      aria-label={`${coche ? "Décocher" : "Sélectionner"} ${nom}`}
      title={coche ? "Décocher" : "Sélectionner"}
      className={cn(
        "absolute left-4 top-4 z-10 flex h-8 w-8 items-center justify-center rounded-lg border-2 border-text shadow-md transition-colors disabled:opacity-40",
        coche ? "bg-text" : "bg-white hover:bg-ink-raised",
        className
      )}
    >
      {coche && <span aria-hidden className="case-pop h-3 w-3 rounded-sm bg-white" style={delaiMs ? { animationDelay: `${delaiMs}ms`, animationFillMode: "backwards" } : undefined} />}
    </button>
  );
}
