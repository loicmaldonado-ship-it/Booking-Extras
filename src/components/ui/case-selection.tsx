"use client";

import { cn } from "@/lib/cn";

// Grande case à cocher posée sur la photo d'une carte (Candidatures, Casting) : contour noir sur fond blanc, bien
// visible même sur une photo claire ou absente ; cochée, elle passe en plein avec un ✓ franc (pas seulement la
// couleur — Mathieu est daltonien). Demande de Loïc (06/12/2026) : « que le bouton de sélection soit visible ».
export function CaseSelection({
  coche,
  onToggle,
  nom,
  disabled = false,
  className,
}: {
  coche: boolean;
  onToggle: () => void;
  nom: string;
  disabled?: boolean;
  className?: string;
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
      aria-label={`${coche ? "Décocher" : "Sélectionner"} ${nom}`}
      title={coche ? "Décocher" : "Sélectionner"}
      className={cn(
        "absolute left-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-lg border-2 border-text text-xl font-bold leading-none shadow-md transition-colors disabled:opacity-40",
        coche ? "bg-coral text-white" : "bg-white text-text/20 hover:text-text/60",
        className
      )}
    >
      ✓
    </button>
  );
}
