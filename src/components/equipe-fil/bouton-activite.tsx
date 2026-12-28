"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "@/components/ui/lien";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { releverActivite, releverActiviteNouvelle } from "@/lib/releve-client";
import { quandCourt, type LigneActivite, type SectionActivite } from "@/lib/equipe-fil/activite";

// Bouton « 🕘 Activité » du bandeau de titre (Casting, Bookings, journée) — 11/12/2026, Loïc : « Activité de la page, on
// peut pas le mettre dans le bandeau avec le titre du haut de la page plutôt ? ». Activité du projet pour la section de
// la page, et elle seule — « dans Booking on voit que Booking, pas le reste », « idem, activité de Casting que
// Casting » : ce que l'équipe a envoyé, et ce qui est arrivé (self-tapes, candidatures, réponses).
//
// 28/12/2026, Loïc : « un écran qui défile les actions, une fenêtre volante pour l'activité sur les pages booking et
// casting ». Le bouton ouvre donc une fenêtre volante, en bas à gauche (la fenêtre d'équipe est à droite) : elle ne
// bloque pas la page, reste ouverte d'une page à l'autre, se relit toute seule, et ce qui arrive entre par le haut.
const SECTIONS: Record<SectionActivite, { nom: string; detail: string }> = {
  casting: { nom: "Casting", detail: "les messages de casting envoyés par l'équipe, les self-tapes et les propositions reçues" },
  booking: { nom: "Booking", detail: "les convocations et messages envoyés par l'équipe, les candidatures et les réponses reçues" },
};

// Même rythme que la fenêtre d'équipe repliée.
const RELEVE_MS = 20_000;
// La fenêtre se souvient d'être ouverte, par section : on la retrouve en changeant de journée ou de page.
const memoire = (section: SectionActivite) => `activite-volante:${section}`;

export function BoutonActivite({ projetId, section }: { projetId: string; section: SectionActivite }) {
  const [ouverte, setOuverte] = useState(false);
  const [lignes, setLignes] = useState<LigneActivite[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [nouveau, setNouveau] = useState(false);
  // Lignes arrivées pendant que la fenêtre était ouverte : elles entrent par le haut, avec la mention « Nouveau ».
  const [arrivees, setArrivees] = useState<Set<string>>(new Set());
  const connues = useRef<Set<string> | null>(null);

  // À l'arrivée sur la page : la fenêtre se rouvre si on l'avait laissée ouverte ; sinon le bouton écrit « nouveau »
  // s'il s'est passé quelque chose depuis la dernière consultation.
  useEffect(() => {
    let arrete = false;
    const depart = setTimeout(async () => {
      let laissee = false;
      try {
        laissee = window.localStorage.getItem(memoire(section)) === "1";
      } catch {}
      if (laissee) {
        if (!arrete) setOuverte(true);
        return;
      }
      // Simple demande (src/app/api/releve), hors de la file des actions serveur. Simple repère : sans réponse, le
      // bouton reste sans mention.
      const releve = await releverActiviteNouvelle(projetId, section);
      if (!arrete && releve) setNouveau(releve.nouveau);
    }, 0);
    return () => {
      arrete = true;
      clearTimeout(depart);
    };
  }, [projetId, section]);

  const relever = useCallback(async () => {
    const res = await releverActivite(projetId, section);
    // Pas de réponse (réseau coupé, session expirée) : on garde ce qui est affiché et on réessaie au tour suivant.
    if (!res) {
      if (connues.current === null) setErreur("Activité impossible à lire (connexion coupée ?). Elle sera relue dans un instant.");
      return;
    }
    if (res.error) {
      setErreur(res.error);
      return;
    }
    setErreur(null);
    const avant = connues.current;
    if (avant) {
      const neuves = res.lignes.filter((l) => !avant.has(l.id)).map((l) => l.id);
      if (neuves.length > 0) setArrivees((prev) => new Set([...prev, ...neuves]));
    }
    connues.current = new Set(res.lignes.map((l) => l.id));
    setLignes(res.lignes);
  }, [projetId, section]);

  // Fenêtre ouverte : lue tout de suite, puis relue toute seule tant que l'onglet est à l'écran.
  useEffect(() => {
    if (!ouverte) return;
    connues.current = null;
    const depart = setTimeout(relever, 0);
    const tour = setInterval(() => {
      if (!document.hidden) void relever();
    }, RELEVE_MS);
    return () => {
      clearTimeout(depart);
      clearInterval(tour);
    };
  }, [ouverte, relever]);

  function basculer() {
    const suite = !ouverte;
    setOuverte(suite);
    setNouveau(false);
    if (suite) {
      setLignes(null);
      setErreur(null);
      setArrivees(new Set());
    }
    try {
      if (suite) window.localStorage.setItem(memoire(section), "1");
      else window.localStorage.removeItem(memoire(section));
    } catch {}
  }

  const visibles = lignes ?? [];

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        onClick={basculer}
        aria-expanded={ouverte}
        title="Ce que l'équipe a envoyé et ce qui est arrivé sur ce projet"
      >
        🕘 Activité
        {/* Étiquette (coins droits, fond foncé) : se voit d'un coup d'œil, sans compter sur la couleur. */}
        {nouveau && <span className="rounded-[3px] bg-text px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-ink">Nouveau</span>}
      </Button>
      {ouverte &&
        createPortal(
          <section
            aria-label={`Activité du ${SECTIONS[section].nom}`}
            className="fenetre-activite fenetre-entree print:hidden fixed bottom-[4.5rem] right-3 z-40 flex h-[min(30rem,calc(100dvh-10rem))] w-[min(20rem,calc(100vw-1.5rem))] flex-col rounded-2xl border-2 border-border-strong bg-ink shadow-xl sm:right-4"
          >
            <header className="flex items-start justify-between gap-2 rounded-t-2xl border-b-2 border-border-strong bg-ink-raised p-3">
              <div className="flex min-w-0 flex-col gap-0.5">
                <h2 className="text-base font-semibold">🕘 Activité du {SECTIONS[section].nom}</h2>
                <p className="text-xs text-text-muted" title={`Les 30 derniers jours sur ce projet : ${SECTIONS[section].detail}.`}>
                  Les 30 derniers jours sur ce projet. Se met à jour toute seule.
                </p>
              </div>
              <button
                type="button"
                onClick={basculer}
                className="shrink-0 rounded-full border-2 border-border-strong bg-ink px-3 py-1 text-sm font-semibold text-text hover:border-text"
              >
                ▾ Replier
              </button>
            </header>
            {erreur && (
              <p role="alert" className="border-b border-border px-3 py-2 text-sm font-semibold text-text">
                ⚠️ {erreur}
              </p>
            )}
            {lignes === null && !erreur ? (
              <p className="py-6 text-center text-sm text-text-muted">Lecture de l&apos;activité…</p>
            ) : visibles.length === 0 && !erreur ? (
              <p className="px-3 py-6 text-center text-sm text-text-muted">Rien côté {SECTIONS[section].nom} sur les 30 derniers jours.</p>
            ) : (
              <ul className="flex min-h-0 flex-1 flex-col overflow-y-auto rounded-b-2xl" aria-live="polite">
                {visibles.map((l) => (
                  <li
                    key={l.id}
                    className={cn("flex flex-col gap-1 border-b border-border px-3 py-2.5 text-sm last:border-b-0", arrivees.has(l.id) && "ligne-arrivee")}
                  >
                    <span className="flex items-center gap-2 text-xs">
                      <strong className="font-semibold text-text">{quandCourt(l.le)}</strong>
                      {arrivees.has(l.id) && (
                        <span className="rounded-[3px] bg-text px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-ink">Nouveau</span>
                      )}
                    </span>
                    <span className="flex items-start gap-2">
                      <span className="min-w-0 flex-1 break-words text-text">{l.texte}</span>
                      {l.lien && (
                        <Link
                          href={l.lien}
                          className="shrink-0 rounded-full border-2 border-border-strong bg-ink px-3 py-1 text-xs font-semibold text-text hover:border-text"
                        >
                          Voir →
                        </Link>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>,
          document.body
        )}
    </>
  );
}
