import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { classeTitreProjet, POLICE_TITRE_DEFAUT, type PoliceTitre } from "@/components/projets/polices-titre";

// Bandeau d'un projet, sur toute la largeur : titre du projet bien visible à gauche, actions à droite, et en dessous
// (facultatif) une ligne de navigation (onglets, journée précédente / suivante).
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
          {surtitre && <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wider text-text-muted">{surtitre}</div>}
          <h1 className={cn("break-words text-text", classeTitreProjet("grand", police))}>{nom}</h1>
          {infos && <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-text-muted">{infos}</div>}
        </div>
        {actions && <div className="flex flex-wrap gap-2 sm:max-w-[50%] sm:justify-end">{actions}</div>}
      </div>
      {dessous}
    </header>
  );
}
