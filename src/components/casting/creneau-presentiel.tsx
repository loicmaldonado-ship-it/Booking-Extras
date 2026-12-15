"use client";

import { useConfirmation } from "@/components/ui/confirmation";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Modale } from "@/components/ui/modale";
import { cn } from "@/lib/cn";
import { jourCourt } from "@/lib/casting-presentiel/jour-court";
import { adresseVoletPresentiel } from "@/lib/casting-presentiel/volet";
import { marquerConvocationPresentiel, placerEnPresentiel, retirerDuPresentiel } from "@/lib/casting-presentiel/actions";
import type { PresentielAssignment, PresentielJourneeAvecCreneaux } from "@/lib/casting-presentiel/journees";

const heure = (h: string) => h.slice(0, 5).replace(":", "h");

// Sur la carte d'un profil dans le Casting (09/12/2026, demande de Loïc : « trop d'aller-retour ») : le jour et le
// créneau de son casting présentiel se choisissent ici, parmi les journées et créneaux déjà créés, sans passer par la
// page de la journée.
export function CreneauPresentiel({
  projetId,
  roleId,
  figurantId,
  nom,
  place,
  journees,
}: {
  projetId: string;
  roleId: string;
  figurantId: string;
  nom: string;
  place: PresentielAssignment | null;
  journees: PresentielJourneeAvecCreneaux[];
}) {
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function choisir(journeeId: string, creneauId: string | null) {
    setErreur(null);
    startTransition(async () => {
      const r = await placerEnPresentiel({ projetId, roleId, figurantId, journeeId, creneauId });
      if (r.error) {
        setErreur(r.error);
        return;
      }
      setOuvert(false);
      router.refresh();
    });
  }

  const { confirmer, fenetre } = useConfirmation();

  async function retirer() {
    if (!(await confirmer({ titre: "Retirer ce profil du présentiel ?", detail: "Son créneau est libéré ; il reste dans le rôle.", bouton: "Oui, retirer", reversible: true }))) return;
    setErreur(null);
    startTransition(async () => {
      const r = await retirerDuPresentiel({ projetId, roleId, figurantId });
      if (r.error) {
        setErreur(r.error);
        return;
      }
      setOuvert(false);
      router.refresh();
    });
  }

  return (
    <>
      {fenetre}
      <button
        type="button"
        onClick={() => {
          setErreur(null);
          setOuvert(true);
        }}
        className={cn(
          "w-full rounded-full border-2 px-3 py-1.5 text-sm font-semibold transition-colors",
          place ? "border-text bg-ink text-text hover:bg-ink-raised-2" : "border-dashed border-border-strong text-text hover:border-text"
        )}
      >
        {place
          ? `📅 ${jourCourt(place.date)}${place.heureDebut ? ` · ${heure(place.heureDebut)}` : " · créneau à choisir"}`
          : "📅 Choisir jour et créneau"}
      </button>
      {place && (
        // Suivi de la convocation : noté tout seul quand un message avec l'horaire part (mail ou texto), ou coché à la
        // main si elle est partie autrement (téléphone, agent…).
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const r = await marquerConvocationPresentiel(place.entryId, !place.convocationEnvoyeeLe);
              if (r.error) alert(r.error);
              else router.refresh();
            })
          }
          title={place.convocationEnvoyeeLe ? "Décocher la convocation" : "Cocher si la convocation est partie autrement (téléphone, agent…)"}
          className={cn(
            "w-full rounded-full border-2 px-2 py-0.5 text-xs font-semibold disabled:opacity-50",
            place.convocationEnvoyeeLe ? "border-text bg-text text-ink" : "border-border-strong text-text hover:border-text"
          )}
        >
          {place.convocationEnvoyeeLe
            ? `✓ 📨 Convoqué·e le ${new Date(place.convocationEnvoyeeLe).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" })}`
            : "📨 Pas convoqué·e : cocher"}
        </button>
      )}

      {ouvert && (
        <Modale
          titre="📅 Casting présentiel"
          sousTitre={`${nom} — choisis un créneau, c'est enregistré tout de suite`}
          onClose={() => setOuvert(false)}
          bloquee={pending}
        >
          {journees.length === 0 ? (
            <p className="text-sm">
              Aucune journée de présentiel sur ce projet.{" "}
              <Button
                type="button"
                variant="secondary"
                taille="petit"
                onClick={() => {
                  setOuvert(false);
                  router.push(adresseVoletPresentiel(), { scroll: false });
                }}
              >
                Créer des journées et des créneaux
              </Button>
            </p>
          ) : (
            <div className="flex max-h-[60vh] flex-col gap-4 overflow-y-auto">
              {journees.map((j) => {
                const ici = place?.journeeId === j.id;
                return (
                  <div key={j.id} className="flex flex-col gap-2">
                    <p className="text-sm font-bold capitalize">
                      {new Date(`${j.date}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}
                      {ici && <span className="ml-2 text-xs font-semibold normal-case text-text-muted">(sa journée actuelle)</span>}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {j.creneaux.map((c) => {
                        const choisi = ici && place?.creneauId === c.id;
                        // Sa propre place ne compte pas dans « complet ».
                        const pris = c.occupants.length - (choisi ? 1 : 0);
                        const complet = pris >= c.capacite;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            disabled={pending}
                            aria-pressed={choisi}
                            data-forme="libre"
                            title={c.occupants.length > 0 ? `Déjà là : ${c.occupants.join(", ")}` : "Personne pour l'instant"}
                            onClick={() => choisir(j.id, c.id)}
                            className={cn(
                              "flex flex-col items-center rounded-xl border-2 px-3 py-1.5 text-sm font-semibold transition-colors disabled:opacity-60",
                              choisi
                                ? "border-text bg-text text-ink"
                                : complet
                                  ? "border-border text-text-muted hover:border-text"
                                  : "border-border-strong text-text hover:border-text"
                            )}
                          >
                            {choisi ? "✓ " : ""}
                            {heure(c.heure_debut)} – {heure(c.heure_fin)}
                            <span className="text-[11px] font-medium">
                              {complet ? `complet (${c.occupants.length}/${c.capacite})` : `${c.occupants.length}/${c.capacite} place${c.capacite > 1 ? "s" : ""}`}
                            </span>
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        disabled={pending}
                        aria-pressed={ici && !place?.creneauId}
                        data-forme="libre"
                        onClick={() => choisir(j.id, null)}
                        className={cn(
                          "rounded-xl border-2 border-dashed px-3 py-1.5 text-sm font-medium transition-colors disabled:opacity-60",
                          ici && !place?.creneauId ? "border-text bg-text text-ink" : "border-border-strong text-text hover:border-text"
                        )}
                      >
                        {ici && !place?.creneauId ? "✓ " : ""}Ce jour, heure à fixer
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {place && (
            <p className="text-xs text-text-muted">
              Changer de jour ou d&apos;heure remet sa convocation « à envoyer » : pense à lui renvoyer.
            </p>
          )}
          {erreur && (
            <p role="alert" className="text-sm text-danger">
              {erreur}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant="ghost"
              taille="petit"
              onClick={() => {
                setOuvert(false);
                router.push(adresseVoletPresentiel(), { scroll: false });
              }}
            >
              ⚙ Gérer les journées et créneaux
            </Button>
            <div className="flex gap-2">
              {place && (
                <Button type="button" variant="danger" disabled={pending} onClick={retirer}>
                  Retirer du présentiel
                </Button>
              )}
              <Button type="button" variant="ghost" disabled={pending} onClick={() => setOuvert(false)}>
                Fermer
              </Button>
            </div>
          </div>
        </Modale>
      )}
    </>
  );
}
