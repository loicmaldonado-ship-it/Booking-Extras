"use client";

import { useState, type ReactNode } from "react";
import Link from "@/components/ui/lien";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { formatDateShort } from "@/lib/format-date";
import { grouperParMois, moisDe } from "@/lib/bookings/mois-journees";

// Rangée des journées d'un projet (J1, J2…). Dès que le tournage s'étale sur plusieurs mois, les journées se rangent
// toutes seules par mois (Loïc, 12/12/2026) : une ligne de boutons « Décembre 2026 · J1 à J6 », et la rangée ne montre
// que le mois choisi — celui de la journée ouverte au départ. Choisir un mois ne change pas de page.
export function RangeeJournees({
  projetId,
  date,
  journees,
  avant,
  apres,
}: {
  projetId: string;
  // la journée ouverte
  date: string;
  journees: { id: string; date: string; numero: number }[];
  // « ← Précédente »
  avant?: ReactNode;
  // « ＋ Journées », « Suivante → »
  apres?: ReactNode;
}) {
  const groupes = grouperParMois(journees);
  const parMois = groupes.length > 1;
  const moisOuvert = moisDe(date);
  const [moisChoisi, setMoisChoisi] = useState(moisOuvert);
  const visibles = parMois ? (groupes.find((g) => g.mois === moisChoisi) ?? groupes[0]).journees : journees;

  return (
    <div className="flex flex-col gap-3">
      {parMois && (
        <div role="group" aria-label="Mois du tournage" className="flex flex-wrap items-center gap-2">
          {groupes.map((g) => (
            <Button
              key={g.mois}
              type="button"
              taille="petit"
              variant={g.mois === moisChoisi ? "primary" : "secondary"}
              aria-pressed={g.mois === moisChoisi}
              onClick={() => setMoisChoisi(g.mois)}
              title={`${g.journees.length} journée${g.journees.length > 1 ? "s" : ""} en ${g.nom.toLowerCase()}`}
            >
              {g.nom} · {g.etendue}
              {g.mois === moisOuvert && g.mois !== moisChoisi ? " · journée ouverte" : ""}
            </Button>
          ))}
        </div>
      )}
      <nav aria-label="Journées du projet" className="flex items-end gap-2">
        {avant}
        {/* Une journée = un onglet (intercalaire) ; la journée ouverte est pleine, posée sur le trait. */}
        <div className="flex min-w-0 flex-1 items-end gap-1 overflow-x-auto border-b-4 border-coral px-1">
          {visibles.map((j) => (
            <Link
              key={j.id}
              href={`/bookings/documents?projet_id=${projetId}&date=${j.date}`}
              aria-current={j.date === date ? "page" : undefined}
              className={cn(
                "flex shrink-0 flex-col items-center rounded-t-xl border-2 border-b-0 px-4 text-center transition-colors",
                j.date === date
                  ? "border-coral bg-coral py-2.5 text-ink"
                  : "border-border bg-ink-raised-2 py-1.5 text-text-muted hover:border-coral hover:text-coral"
              )}
            >
              <span className="text-[11px] font-bold uppercase tracking-wide">J{j.numero}</span>
              <span className="text-sm font-semibold">{formatDateShort(j.date)}</span>
            </Link>
          ))}
        </div>
        {apres}
      </nav>
    </div>
  );
}
