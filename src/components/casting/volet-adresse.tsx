"use client";

import { useCallback, useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

// Volet qui s'ouvre sur le côté droit, par-dessus le Casting (09/12/2026, « 📅 Présentiel » mis à part des Rôles,
// Silhouettes et Doublures). Ouvert par l'adresse (?presentiel=1, ?journee=…) : son contenu est préparé côté serveur,
// et le fermer revient au Casting tel qu'il était, sans remonter en haut. Échap ou clic à côté pour fermer.
const pasAbonnement = () => () => {};

export function VoletAdresse({
  titre,
  sousTitre,
  fermerHref,
  large = false,
  children,
}: {
  titre: ReactNode;
  sousTitre?: ReactNode;
  fermerHref: string;
  // Une journée entière (tableau, créneaux, planning) : volet plus large.
  large?: boolean;
  children: ReactNode;
}) {
  const router = useRouter();
  const ref = useRef<HTMLDivElement>(null);
  const fermer = useCallback(() => router.replace(fermerHref, { scroll: false }), [router, fermerHref]);
  // Le volet peut être ouvert dès le chargement (adresse ?journee=…) : on ne le dessine qu'une fois dans le navigateur,
  // sinon le rendu serveur (rien) et celui du navigateur (le volet) diffèrent.
  const monte = useSyncExternalStore(pasAbonnement, () => true, () => false);

  useEffect(() => {
    function surTouche(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      // Une fenêtre ouverte par-dessus le volet se ferme d'abord.
      const fenetres = document.querySelectorAll('[role="dialog"]');
      if (fenetres[fenetres.length - 1] !== ref.current) return;
      fermer();
    }
    document.addEventListener("keydown", surTouche);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", surTouche);
      document.body.style.overflow = overflow;
    };
  }, [fermer]);

  if (!monte) return null;

  return createPortal(
    <div ref={ref} role="dialog" aria-modal="true" aria-label="Casting présentiel" className="fond-entree fixed inset-0 z-50 flex justify-end bg-ink/50" onClick={fermer}>
      <div
        className={cn(
          "volet-entree flex h-full w-full flex-col overflow-y-auto border-l-2 border-border-strong bg-ink-raised shadow-xl",
          large ? "max-w-6xl" : "max-w-2xl"
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-border bg-ink-raised px-5 py-4">
          <div>
            <h2 className="text-lg font-semibold">{titre}</h2>
            {sousTitre && <p className="text-sm text-text-muted">{sousTitre}</p>}
          </div>
          <Button type="button" variant="secondary" taille="petit" onClick={fermer}>
            Fermer ✕
          </Button>
        </div>
        <div className="flex flex-col gap-4 p-5">{children}</div>
      </div>
    </div>,
    document.body
  );
}
