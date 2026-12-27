import { ButtonLink } from "@/components/ui/button";
import { AjouterJourneesForm } from "@/components/essayages/ajouter-journees-form";
import { CreneauxPanel } from "@/components/essayages/creneaux-panel";
import { JourneeDeleteButton } from "@/components/bookings/journee-delete-button";
import {
  addPresentielCreneau,
  creerJourneesPresentielSurPlace,
  deletePresentielJournee,
  enregistrerPausePresentiel,
  generatePresentielCreneaux,
  removePresentielCreneau,
} from "@/lib/casting-presentiel/actions";
import { pauseDe } from "@/lib/casting-presentiel/pause";
import type { PresentielJourneeAvecCreneaux } from "@/lib/casting-presentiel/journees";
import { formatDateLong } from "@/lib/format-date";
import type { Genre } from "@/lib/figurants/types";

// Contenu du volet « 📅 Présentiel » du Casting (09/12/2026) : les journées, leurs créneaux, et l'ajout de journées.
// Une journée s'ouvre dans le même volet (convocations, suivi, planning) : on ne quitte jamais le Casting.
export function ListeJourneesPresentiel({
  projetId,
  journees,
  lienJournee,
  videosARanger = {},
}: {
  projetId: string;
  journees: PresentielJourneeAvecCreneaux[];
  lienJournee: (date: string) => string;
  // Vidéos déposées dans le bac de chaque journée, pas encore rangées (par id de journée).
  videosARanger?: Record<string, number>;
}) {
  return (
    <>
      {journees.length === 0 && (
        <p className="text-sm">Aucune journée pour l&apos;instant : choisis les jours sur le calendrier ci-dessous.</p>
      )}
      {journees.map((j) => {
        const nbProfils = j.creneaux.reduce((n, c) => n + c.occupants.length, 0);
        const places = j.creneaux.reduce((n, c) => n + c.capacite, 0);
        return (
          <section key={j.id} id={`efface-${j.id}`} className="flex flex-col gap-2 rounded-xl border border-border-strong bg-ink p-3">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-semibold first-letter:uppercase">📅 {formatDateLong(j.date)}</h3>
              <span className="text-sm text-text-muted">
                {j.creneaux.length} créneau{j.creneaux.length > 1 ? "x" : ""} · {nbProfils}/{places} place{places > 1 ? "s" : ""} prise
                {nbProfils > 1 ? "s" : ""}
              </span>
              {(videosARanger[j.id] ?? 0) > 0 && (
                <span className="rounded-full border-2 border-text px-2 py-0.5 text-xs font-semibold">
                  📹 {videosARanger[j.id]} vidéo{videosARanger[j.id] > 1 ? "s" : ""} à ranger
                </span>
              )}
              <ButtonLink href={lienJournee(j.date)} scroll={false} taille="petit" className="ml-auto">
                Ouvrir la journée →
              </ButtonLink>
            </div>
            <details>
              <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-full border border-border-strong px-3 py-1 text-sm font-semibold hover:border-text [&::-webkit-details-marker]:hidden">
                ⏰ Créneaux ▾
              </summary>
              <div className="mt-2">
                <CreneauxPanel
                  creneaux={j.creneaux.map((c) => ({ id: c.id, heure_debut: c.heure_debut, heure_fin: c.heure_fin, capacite: c.capacite }))}
                  assignments={j.creneaux.flatMap((c) => c.genres.map((genre) => ({ creneau_id: c.id, genre: genre as Genre | null })))}
                  generateCreneaux={generatePresentielCreneaux.bind(null, j.id)}
                  addCreneau={addPresentielCreneau.bind(null, j.id)}
                  removeCreneau={removePresentielCreneau}
                  pause={pauseDe(j.pause_debut, j.pause_fin)}
                  enregistrerPause={enregistrerPausePresentiel.bind(null, j.id)}
                />
              </div>
            </details>
            {nbProfils === 0 && (
              <span className="relative inline-flex h-8 w-8">
                <JourneeDeleteButton journeeId={j.id} action={deletePresentielJournee} />
              </span>
            )}
          </section>
        );
      })}
      <section className="flex flex-col gap-2">
        <h3 className="text-base font-semibold">Ajouter des journées</h3>
        <p className="text-sm text-text-muted">Clique les jours voulus (plusieurs à la fois), puis valide une seule fois.</p>
        <AjouterJourneesForm
          key={journees.map((j) => j.date).join(",")}
          action={creerJourneesPresentielSurPlace.bind(null, projetId)}
          existingDates={journees.map((j) => j.date)}
        />
      </section>
    </>
  );
}
