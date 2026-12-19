import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { classeTitreProjet, POLICE_TITRE_DEFAUT, type PoliceTitre } from "@/components/projets/polices-titre";

// Bandeau d'un projet, sur toute la largeur : nom de la page (surtitre, assez gros pour savoir d'un coup d'œil où on
// est), titre du projet bien visible à gauche, actions à droite, et en dessous (facultatif) une ligne de navigation.
// Les boutons et badges du surtitre gardent leur petite taille (text-xs dans leurs propres classes).
export function BandeauProjet({
  surtitre,
  nom,
  infos,
  actions,
  dessous,
  police = POLICE_TITRE_DEFAUT,
  className,
}: {
  surtitre?: ReactNode;
  nom: string;
  infos?: ReactNode;
  actions?: ReactNode;
  dessous?: ReactNode;
  police?: PoliceTitre;
  className?: string;
}) {
  return (
    <header className={cn("flex flex-col gap-3", className)}>
      <div className="flex flex-col gap-4 rounded-2xl border border-border bg-ink px-5 py-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:px-7">
        <div className="flex min-w-0 flex-col gap-1.5">
          {surtitre && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-2xl font-bold uppercase tracking-wide text-text sm:text-3xl">
              {surtitre}
            </div>
          )}
          <h1 className={cn("break-words text-text", classeTitreProjet("grand", police))}>{nom}</h1>
          {infos && <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-text-muted">{infos}</div>}
        </div>
        {/* « bandeau-actions » : raccourcis plus lisibles (globals.css, demande de Loïc du 19/12/2026). */}
        {actions && <div className="bandeau-actions flex flex-wrap gap-2.5 sm:max-w-[50%] sm:justify-end">{actions}</div>}
      </div>
      {dessous}
    </header>
  );
}
