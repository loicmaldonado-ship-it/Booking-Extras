"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";

import { Button } from "@/components/ui/button";
// Fenêtre par-dessus la page (envoi de messages…) plutôt qu'un bandeau de
// plus dans la page. Échap ou clic à côté pour fermer, sauf pendant un envoi.
export function Modale({
  titre,
  sousTitre,
  onClose,
  bloquee = false,
  masquee = false,
  large = false,
  tresLarge = false,
  superposee = false,
  children,
}: {
  titre: ReactNode;
  sousTitre?: ReactNode;
  onClose: () => void;
  bloquee?: boolean;
  // Fenêtre fermée mais gardée en mémoire : ce qui a été saisi à l'intérieur est retrouvé à la réouverture.
  masquee?: boolean;
  large?: boolean;
  // Formulaire en deux colonnes (ex. annonce + aperçu de l'affiche).
  tresLarge?: boolean;
  // Ouverte par-dessus l'aperçu 👁️ d'un profil (lui-même au-dessus de tout) : passe devant.
  superposee?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (masquee) return;
    function surTouche(e: KeyboardEvent) {
      if (e.key !== "Escape" || bloquee) return;
      // Fenêtres empilées : seule celle du dessus se ferme.
      const fenetres = document.querySelectorAll('[role="dialog"]');
      if (fenetres[fenetres.length - 1] !== ref.current) return;
      // Ne va pas plus loin : un aperçu 👁️ ouvert dessous (qui écoute sur window) reste ouvert.
      e.stopPropagation();
      onClose();
    }
    document.addEventListener("keydown", surTouche);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", surTouche);
      document.body.style.overflow = overflow;
    };
  }, [onClose, bloquee, masquee]);

  // « Le reflet » : une lumière douce passe une fois sur le bouton principal (jamais sur « Supprimer »).
  useEffect(() => {
    if (masquee) return;
    const boutons = [...(ref.current?.querySelectorAll<HTMLButtonElement>(".btn-plein:not(:disabled, [class*='bg-danger'])") ?? [])];
    const principal = boutons.at(-1);
    if (!principal) return;
    // Dans une longue fenêtre, le bouton est plus bas que l'écran : le reflet attend qu'on le voie.
    let fin: ReturnType<typeof setTimeout> | undefined;
    const guetteur = new IntersectionObserver(
      ([vu]) => {
        if (!vu.isIntersecting) return;
        guetteur.disconnect();
        principal.classList.add("btn-reflet");
        fin = setTimeout(() => principal.classList.remove("btn-reflet"), 1200);
      },
      { threshold: 0.9 },
    );
    guetteur.observe(principal);
    return () => {
      guetteur.disconnect();
      clearTimeout(fin);
      principal.classList.remove("btn-reflet");
    };
  }, [masquee]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      hidden={masquee}
      className={cn("fond-entree fixed inset-0 flex items-end justify-center bg-ink/60 p-4 sm:items-center", superposee ? "z-[1000]" : "z-50", masquee && "hidden")}
      onClick={() => !bloquee && onClose()}
    >
      <div
        className={cn(
          "fenetre-entree flex max-h-[90vh] w-full flex-col gap-4 overflow-y-auto rounded-2xl border border-border bg-ink-raised p-5 shadow-xl",
          tresLarge ? "max-w-6xl" : large ? "max-w-3xl" : "max-w-xl"
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold">{titre}</h3>
            {sousTitre && <p className="text-sm text-text-muted">{sousTitre}</p>}
          </div>
          <Button variant="ghost" taille="petit"
            type="button"
            onClick={onClose}
            disabled={bloquee}
          >
            Fermer
          </Button>
        </div>
        {children}
      </div>
    </div>,
    document.body
  );
}
