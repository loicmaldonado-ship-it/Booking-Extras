"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Modale } from "@/components/ui/modale";
import { useConfirmation } from "@/components/ui/confirmation";
import { effacerDeLaCorbeille, lireCorbeille, restaurerDeLaCorbeille } from "@/lib/corbeille/actions";
import { CORBEILLE_JOURS, GENRES_CORBEILLE, joursRestants, libelleReste, type ElementCorbeille } from "@/lib/corbeille/regles";

const jour = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", timeZone: "Europe/Paris" });
const heure = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });
// « 29/12 à 11h47 ».
const quand = (iso: string) => `${jour.format(new Date(iso))} à ${heure.format(new Date(iso)).replace(":", "h")}`;

// Corbeille de 30 jours (29/12/2026) : bouton « 🗑 Corbeille » d'une section. Il ouvre une fenêtre avec ce qui a été
// supprimé depuis 30 jours — pour un projet (rôles, journées, personnes retirées d'une journée) ou pour la Base
// Profils (fiches, compte propriétaire). La liste n'est lue qu'à l'ouverture : la page n'attend rien de plus.
export function BoutonCorbeille({ projetId, fiches = false, contenu }: { projetId?: string | null; fiches?: boolean; contenu: string }) {
  const { confirmer, fenetre } = useConfirmation();
  const [ouverte, setOuverte] = useState(false);
  const [elements, setElements] = useState<ElementCorbeille[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [enCoursId, setEnCoursId] = useState<string | null>(null);
  const [, demarrer] = useTransition();
  // Repère « maintenant » pris à l'ouverture (jours restants).
  const [maintenant, setMaintenant] = useState(() => new Date());

  function ouvrir() {
    setOuverte(true);
    setElements(null);
    setErreur(null);
    setInfo(null);
    setMaintenant(new Date());
    demarrer(async () => {
      const res = await lireCorbeille({ projetId, fiches });
      if (res.error) setErreur(res.error);
      else setElements(res.elements ?? []);
    });
  }

  function restaurer(e: ElementCorbeille) {
    if (enCoursId) return;
    setEnCoursId(e.id);
    setErreur(null);
    setInfo(null);
    demarrer(async () => {
      const res = await restaurerDeLaCorbeille(e.id);
      setEnCoursId(null);
      if (res.error) {
        setErreur(res.error);
        return;
      }
      setInfo(res.message ?? "♻️ Restauré.");
      setElements((avant) => (avant ?? []).filter((x) => x.id !== e.id));
    });
  }

  async function effacer(e: ElementCorbeille) {
    if (enCoursId) return;
    const ok = await confirmer({
      titre: `Effacer définitivement « ${e.titre} » ?`,
      detail: "La copie gardée dans la corbeille et ses fichiers seront effacés tout de suite. Plus aucune restauration possible.",
      bouton: "Oui, effacer définitivement",
    });
    if (!ok) return;
    setEnCoursId(e.id);
    setErreur(null);
    setInfo(null);
    demarrer(async () => {
      const res = await effacerDeLaCorbeille(e.id);
      setEnCoursId(null);
      if (res.error) setErreur(res.error);
      else setElements((avant) => (avant ?? []).filter((x) => x.id !== e.id));
    });
  }

  return (
    <>
      <Button type="button" variant="secondary" onClick={ouvrir}>
        🗑 Corbeille
      </Button>
      {ouverte && (
        <Modale titre="🗑 Corbeille" sousTitre={`${contenu} — gardé ${CORBEILLE_JOURS} jours, puis effacé pour de bon`} onClose={() => setOuverte(false)} large>
          <div className="flex flex-col gap-3">
            {info && (
              <p role="status" className="rounded-xl border-2 border-border-strong bg-ink-raised px-3 py-2 text-sm font-semibold text-text">
                {info}
              </p>
            )}
            {erreur && (
              <p role="alert" className="rounded-xl border-2 border-border-strong bg-ink-raised px-3 py-2 text-sm font-semibold text-text">
                ⚠️ {erreur}
              </p>
            )}
            {!elements && !erreur && <p className="text-sm text-text-muted">Lecture de la corbeille…</p>}
            {elements && elements.length === 0 && (
              <p className="text-sm text-text">
                {info ? "La corbeille est vide." : `La corbeille est vide : rien n'a été supprimé ici depuis ${CORBEILLE_JOURS} jours.`}
              </p>
            )}
            {elements && elements.length > 0 && (
              <ul className="flex flex-col gap-2">
                {elements.map((e) => {
                  const genre = GENRES_CORBEILLE[e.genre];
                  const occupe = enCoursId === e.id;
                  return (
                    <li key={e.id} className="flex flex-wrap items-center gap-3 rounded-xl border-2 border-border-strong bg-ink px-3 py-2.5">
                      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="text-xs font-bold uppercase tracking-wide text-text">
                          {genre.emoji} {genre.nom}
                        </span>
                        <span className="text-base font-bold text-text">{e.titre}</span>
                        {e.detail && <span className="text-sm text-text">{e.detail}</span>}
                        <span className="text-sm text-text-muted">
                          Supprimé{e.supprimePar ? ` par ${e.supprimePar}` : ""} le {quand(e.supprimeLe)} ·{" "}
                          {libelleReste(joursRestants(e.supprimeLe, maintenant))}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button type="button" disabled={!!enCoursId} onClick={() => restaurer(e)}>
                          {occupe ? "…" : "♻️ Restaurer"}
                        </Button>
                        <Button type="button" variant="ghostDanger" disabled={!!enCoursId} onClick={() => void effacer(e)}>
                          Effacer définitivement
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </Modale>
      )}
      {fenetre}
    </>
  );
}
