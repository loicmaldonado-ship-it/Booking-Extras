"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export type OngletCompte = { id: string; label: string; badge?: number; contenu: ReactNode };

// Espace candidat·e : un onglet à la fois plutôt qu'une longue page de cartes. Tous les panneaux restent dans la page
// (masqués) : un formulaire commencé ne se perd pas quand on change d'onglet. L'onglet ouvert se retrouve dans l'adresse
// (?onglet=…), pour un lien direct ou un rechargement.
export function OngletsCompte({ onglets, initial }: { onglets: OngletCompte[]; initial: string }) {
  const [actif, setActif] = useState(onglets.some((o) => o.id === initial) ? initial : onglets[0].id);

  function choisir(id: string) {
    setActif(id);
    window.history.replaceState(null, "", `?onglet=${id}`);
  }

  return (
    <div className="flex flex-col gap-6">
      <div role="tablist" aria-label="Mon espace" className="flex flex-wrap gap-1 rounded-xl border border-border-strong bg-ink-raised p-1">
        {onglets.map((o) => (
          <button
            key={o.id}
            type="button"
            role="tab"
            id={`onglet-${o.id}`}
            aria-selected={actif === o.id}
            aria-controls={`panneau-${o.id}`}
            onClick={() => choisir(o.id)}
            className={cn(
              "flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold transition-colors",
              actif === o.id ? "bg-coral text-ink shadow-sm" : "text-text hover:bg-ink"
            )}
          >
            {o.label}
            {o.badge ? (
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none",
                  actif === o.id ? "bg-ink text-coral" : "bg-coral text-ink"
                )}
              >
                {o.badge}
              </span>
            ) : null}
          </button>
        ))}
      </div>
      {onglets.map((o) => (
        <div
          key={o.id}
          role="tabpanel"
          id={`panneau-${o.id}`}
          aria-labelledby={`onglet-${o.id}`}
          hidden={actif !== o.id}
          className="flex flex-col gap-6"
        >
          {o.contenu}
        </div>
      ))}
    </div>
  );
}
