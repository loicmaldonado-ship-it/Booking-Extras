"use client";

import { useEffect, useState } from "react";
import Link from "@/components/ui/lien";
import { Button } from "@/components/ui/button";
import { Modale } from "@/components/ui/modale";
import { lireActivite } from "@/lib/equipe-fil/actions";
import { releverActiviteNouvelle } from "@/lib/releve-client";
import { quandCourt, type LigneActivite, type SectionActivite } from "@/lib/equipe-fil/activite";

// Bouton « 🕘 Activité » du bandeau de titre (Casting, Bookings, journée) — 11/12/2026, Loïc : « Activité de la page, on
// peut pas le mettre dans le bandeau avec le titre du haut de la page plutôt ? En fenêtre pop-up ». Ouvre le tableau
// d'activité du projet pour la section de la page, et elle seule — « dans Booking on voit que Booking, pas le reste »,
// « idem, activité de Casting que Casting » : ce que l'équipe a envoyé, et ce qui est arrivé (self-tapes, candidatures,
// réponses).
const SECTIONS: Record<SectionActivite, { nom: string; detail: string }> = {
  casting: { nom: "Casting", detail: "les messages de casting envoyés par l'équipe, les self-tapes et les propositions reçues" },
  booking: { nom: "Booking", detail: "les convocations et messages envoyés par l'équipe, les candidatures et les réponses reçues" },
};

export function BoutonActivite({ projetId, section }: { projetId: string; section: SectionActivite }) {
  const [ouverte, setOuverte] = useState(false);
  const [lignes, setLignes] = useState<LigneActivite[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [nouveau, setNouveau] = useState(false);

  // À l'arrivée sur la page : le bouton écrit « nouveau » s'il s'est passé quelque chose depuis la dernière consultation.
  useEffect(() => {
    let arrete = false;
    const depart = setTimeout(async () => {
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

  async function ouvrir() {
    setOuverte(true);
    setNouveau(false);
    setErreur(null);
    try {
      const res = await lireActivite(projetId, section);
      if (res.error) setErreur(res.error);
      else setLignes(res.lignes);
    } catch {
      setErreur("Activité impossible à lire (connexion coupée ?). Ferme et rouvre la fenêtre.");
    }
  }

  const visibles = lignes ?? [];

  return (
    <>
      <Button type="button" variant="secondary" onClick={ouvrir} title="Ce que l'équipe a envoyé et ce qui est arrivé sur ce projet">
        🕘 Activité
        {/* Étiquette (coins droits, fond foncé) : se voit d'un coup d'œil, sans compter sur la couleur. */}
        {nouveau && <span className="rounded-[3px] bg-text px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-ink">Nouveau</span>}
      </Button>
      {ouverte && (
        <Modale
          titre={`🕘 Activité du ${SECTIONS[section].nom}`}
          sousTitre={`Les 30 derniers jours sur ce projet : ${SECTIONS[section].detail}.`}
          onClose={() => setOuverte(false)}
        >
          <div className="flex flex-col gap-3">
            {erreur && <p role="alert" className="text-sm font-semibold text-text">⚠️ {erreur}</p>}
            {lignes === null && !erreur ? (
              <p className="py-6 text-center text-sm text-text-muted">Lecture de l&apos;activité…</p>
            ) : visibles.length === 0 && !erreur ? (
              <p className="py-6 text-center text-sm text-text-muted">
                Rien côté {SECTIONS[section].nom} sur les 30 derniers jours.
              </p>
            ) : (
              <ul className="flex max-h-[60vh] flex-col overflow-y-auto rounded-2xl border-2 border-border-strong">
                {visibles.map((l) => (
                  <li key={l.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border px-4 py-3 text-sm last:border-b-0">
                    <span className="w-full text-xs text-text-muted sm:w-36 sm:shrink-0">
                      <strong className="font-semibold text-text">{quandCourt(l.le)}</strong>
                    </span>
                    <span className="min-w-0 flex-1 break-words text-text">{l.texte}</span>
                    {l.lien && (
                      <Link
                        href={l.lien}
                        onClick={() => setOuverte(false)}
                        className="rounded-full border-2 border-border-strong bg-ink px-3 py-1 text-xs font-semibold text-text hover:border-text"
                      >
                        Voir →
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Modale>
      )}
    </>
  );
}
