"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Modale } from "@/components/ui/modale";
import { QuestionsManager } from "@/components/annonces/questions-manager";
import { DatesManager } from "@/components/annonces/dates-manager";
import { MoodboardPanel } from "@/components/annonces/moodboard-panel";
import { ProfilsManager } from "@/components/annonces/profils-manager";
import type { AnnonceQuestion, QuestionTemplate } from "@/lib/annonces/questions";
import type { AnnonceDate } from "@/lib/annonces/dates";
import type { MoodboardPhoto } from "@/lib/annonces/moodboard";
import type { AnnonceProfil } from "@/lib/annonces/profils-types";

// Profils recherchés, questions, dates et moodboard dans une fenêtre (10/12/2026, demande de Loïc) : on reste sur les
// candidatures de l'annonce, sans ouvrir une autre page. Chaque réglage s'enregistre tout de suite, comme sur la page
// de l'annonce.
export function FenetreReglagesAnnonce({
  annonceId,
  questions,
  templates,
  dates,
  disposParCalendrier,
  photos,
  profils,
}: {
  annonceId: string;
  questions: AnnonceQuestion[];
  templates: QuestionTemplate[];
  dates: AnnonceDate[];
  disposParCalendrier: boolean;
  photos: MoodboardPhoto[];
  profils: AnnonceProfil[];
}) {
  const [ouverte, setOuverte] = useState(false);
  return (
    <>
      <Button type="button" variant="secondary" taille="petit" onClick={() => setOuverte(true)}>
        📝 Questions, dates, moodboard
      </Button>
      {ouverte && (
        <Modale
          titre="📝 Questions, dates, moodboard"
          sousTitre="Chaque changement est enregistré tout de suite."
          onClose={() => setOuverte(false)}
          large
        >
          <section className="flex flex-col gap-2">
            <h3 className="text-base font-semibold">Profils recherchés</h3>
            <p className="text-sm text-text-muted">
              Facultatif. La personne coche le ou les profils pour lesquels elle postule ; Candidatures affiche un onglet par
              profil. « À deux » : elle saisit aussi son ou sa partenaire.
            </p>
            <ProfilsManager annonceId={annonceId} profils={profils} />
          </section>
          <section className="flex flex-col gap-2 border-t border-border pt-4">
            <h3 className="text-base font-semibold">Questions (Oui/Non)</h3>
            <p className="text-sm text-text-muted">Posées aux candidat·es sur le formulaire public, en plus du message obligatoire.</p>
            <QuestionsManager annonceId={annonceId} questions={questions} templates={templates} />
          </section>
          <section className="flex flex-col gap-2 border-t border-border pt-4">
            <h3 className="text-base font-semibold">Dates de disponibilité à demander</h3>
            <p className="text-sm text-text-muted">Ajoute des jours un par un, ou toute une période de tournage (du … au …).</p>
            <DatesManager annonceId={annonceId} dates={dates} disposParCalendrier={disposParCalendrier} />
          </section>
          <div className="border-t border-border pt-4">
            <MoodboardPanel annonceId={annonceId} photos={photos} />
          </div>
        </Modale>
      )}
    </>
  );
}
