"use client";

import { useState, type ReactNode } from "react";
import { CalendarX, Camera, FileText, Megaphone, MessageCircle, Settings, UserRound, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

export type OngletCompte = { id: string; label: string; badge?: number; contenu: ReactNode };

// Une icône par onglet (choisie ici : un composant ne passe pas du serveur au client).
const ICONES: Record<string, LucideIcon> = {
  fiche: UserRound,
  photos: Camera,
  annonces: Megaphone,
  candidatures: FileText,
  messages: MessageCircle,
  dispos: CalendarX,
  reglages: Settings,
};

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
    <div className="flex flex-col gap-5">
      <div role="tablist" aria-label="Mon espace" className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {onglets.map((o, i) => {
          const Icone = ICONES[o.id];
          const selectionne = actif === o.id;
          return (
            <button
              key={o.id}
              type="button"
              role="tab"
              id={`onglet-${o.id}`}
              aria-selected={selectionne}
              aria-controls={`panneau-${o.id}`}
              onClick={() => choisir(o.id)}
              className={cn(
                "relative flex items-center justify-center gap-2 whitespace-nowrap rounded-xl border-2 px-3 py-2.5 text-sm font-semibold transition-colors lg:flex-col lg:gap-1.5 lg:py-3",
                // Sur téléphone, le dernier onglet seul sur sa ligne prend toute la largeur.
                i === onglets.length - 1 && onglets.length % 2 === 1 && "col-span-2 sm:col-span-1",
                selectionne
                  ? "border-coral bg-coral text-ink shadow-md"
                  : "border-border-strong bg-ink text-text hover:border-coral hover:text-coral"
              )}
            >
              {Icone && <Icone className="h-4 w-4 shrink-0 lg:h-5 lg:w-5" aria-hidden />}
              {o.label}
              {o.badge ? (
                <span
                  className={cn(
                    "min-w-5 rounded-full px-1.5 py-0.5 text-center text-[11px] font-bold leading-none lg:absolute lg:-right-2 lg:-top-2 lg:shadow-sm",
                    selectionne ? "bg-ink text-coral lg:ring-2 lg:ring-coral" : "bg-coral text-ink"
                  )}
                >
                  {o.badge}
                </span>
              ) : null}
            </button>
          );
        })}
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
