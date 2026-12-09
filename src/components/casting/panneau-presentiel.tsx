import { MenuDeroulant } from "@/components/ui/menu-deroulant";
import { ButtonLink } from "@/components/ui/button";
import { AjouterJourneesForm } from "@/components/essayages/ajouter-journees-form";
import { CreneauxPanel } from "@/components/essayages/creneaux-panel";
import { JourneeDeleteButton } from "@/components/bookings/journee-delete-button";
import {
  addPresentielCreneau,
  creerJourneesPresentielSurPlace,
  deletePresentielJournee,
  generatePresentielCreneaux,
  removePresentielCreneau,
} from "@/lib/casting-presentiel/actions";
import type { PresentielJourneeAvecCreneaux } from "@/lib/casting-presentiel/journees";
import { jourCourt } from "@/lib/casting-presentiel/jour-court";
import type { Genre } from "@/lib/figurants/types";

// « 📅 Présentiel » dans les boutons du Casting (09/12/2026, demande de Loïc) : comme « Partager au réal », un panneau
// qui s'ouvre sur place pour créer les journées et leurs créneaux, sans quitter le Casting.
export function PanneauPresentiel({ projetId, journees }: { projetId: string; journees: PresentielJourneeAvecCreneaux[] }) {
  return (
    <MenuDeroulant>
      <summary className="inline-flex cursor-pointer list-none items-center justify-center gap-2 rounded-full border-2 border-text bg-ink px-5 py-2.5 text-sm font-semibold text-coral shadow-sm hover:bg-coral/10 [&::-webkit-details-marker]:hidden">
        📅 Présentiel{journees.length > 0 ? ` · ${journees.length} jour${journees.length > 1 ? "s" : ""}` : ""} ▾
      </summary>
      <div className="absolute right-0 top-full z-20 mt-2 flex max-h-[75vh] w-[min(44rem,100%)] flex-col gap-4 overflow-y-auto rounded-2xl border border-border-strong bg-ink p-4 shadow-lg">
        {journees.map((j) => {
          const nbProfils = j.creneaux.reduce((n, c) => n + c.occupants.length, 0);
          return (
            <details key={j.id} className="rounded-xl border border-border-strong">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 px-3 py-2 [&::-webkit-details-marker]:hidden">
                <b>📅 {jourCourt(j.date)}</b>
                <span className="text-sm text-text-muted">
                  {j.creneaux.length} créneau{j.creneaux.length > 1 ? "x" : ""} · {nbProfils} profil{nbProfils > 1 ? "s" : ""} placé
                  {nbProfils > 1 ? "s" : ""}
                </span>
                <span className="ml-auto text-sm font-semibold">Créneaux ▾</span>
              </summary>
              <div className="flex flex-col gap-3 border-t border-border p-3">
                <CreneauxPanel
                  creneaux={j.creneaux.map((c) => ({ id: c.id, heure_debut: c.heure_debut, heure_fin: c.heure_fin, capacite: c.capacite }))}
                  assignments={j.creneaux.flatMap((c) => c.genres.map((genre) => ({ creneau_id: c.id, genre: genre as Genre | null })))}
                  generateCreneaux={generatePresentielCreneaux.bind(null, j.id)}
                  addCreneau={addPresentielCreneau.bind(null, j.id)}
                  removeCreneau={removePresentielCreneau}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <ButtonLink href={`/casting/presentiel/journee?projet_id=${projetId}&date=${j.date}`} variant="secondary" taille="petit">
                    📨 Convocations et suivi du jour →
                  </ButtonLink>
                  {nbProfils === 0 && (
                    <span className="relative inline-flex h-8 w-8">
                      <JourneeDeleteButton journeeId={j.id} action={deletePresentielJournee} />
                    </span>
                  )}
                </div>
              </div>
            </details>
          );
        })}
        <div className="flex flex-col gap-2">
          <p className="text-sm font-semibold">Ajouter des journées</p>
          <p className="text-xs text-text-muted">Clique les jours voulus (plusieurs à la fois), puis valide une seule fois.</p>
          <AjouterJourneesForm
            key={journees.map((j) => j.date).join(",")}
            action={creerJourneesPresentielSurPlace.bind(null, projetId)}
            existingDates={journees.map((j) => j.date)}
          />
        </div>
      </div>
    </MenuDeroulant>
  );
}
