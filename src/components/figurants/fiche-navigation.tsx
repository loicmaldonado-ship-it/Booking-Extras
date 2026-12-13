"use client";

import { useEffect } from "react";
import Link from "@/components/ui/lien";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/cn";

// Barre « Précédent · 12 / 340 · Suivant » en haut d'une fiche ouverte depuis la liste Base Profils : on parcourt les
// fiches de la liste telle qu'elle était filtrée, sans y revenir. Les flèches ← → du clavier font la même chose
// (sauf pendant la saisie d'un champ ou quand une fenêtre, par exemple une photo agrandie, est ouverte).
export function FicheNavigation({
  precedentHref,
  suivantHref,
  position,
  total,
}: {
  precedentHref: string | null;
  suivantHref: string | null;
  position: number;
  total: number;
}) {
  const router = useRouter();

  useEffect(() => {
    function surTouche(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      const cible = e.target as HTMLElement | null;
      if (cible && (cible.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(cible.tagName))) return;
      // Une fenêtre ouverte (photo agrandie, confirmation…) garde les flèches pour elle.
      if (document.querySelector('[role="dialog"], .fixed.inset-0')) return;
      if (e.key === "ArrowLeft" && precedentHref) router.push(precedentHref);
      else if (e.key === "ArrowRight" && suivantHref) router.push(suivantHref);
    }
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
  }, [precedentHref, suivantHref, router]);

  const bouton = "rounded-full border border-border-strong bg-ink-raised px-4 py-1.5 text-sm font-medium";
  return (
    <nav aria-label="Parcourir les fiches de la liste" className="flex flex-wrap items-center gap-3">
      {precedentHref ? (
        <Link href={precedentHref} className={cn(bouton, "hover:border-coral hover:text-coral")}>
          ‹ Précédent
        </Link>
      ) : (
        <span aria-disabled="true" className={cn(bouton, "cursor-default opacity-40")}>
          ‹ Précédent
        </span>
      )}
      <span className="text-sm tabular-nums text-text-muted">
        {position} / {total}
      </span>
      {suivantHref ? (
        <Link href={suivantHref} className={cn(bouton, "hover:border-coral hover:text-coral")}>
          Suivant ›
        </Link>
      ) : (
        <span aria-disabled="true" className={cn(bouton, "cursor-default opacity-40")}>
          Suivant ›
        </span>
      )}
    </nav>
  );
}
