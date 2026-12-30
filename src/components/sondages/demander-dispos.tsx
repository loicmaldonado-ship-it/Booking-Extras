"use client";

import { useId, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";
import { SelectMenu } from "@/components/ui/menu-choix";
import { MultiDateCalendar } from "@/components/ui/multi-date-calendar";
import { creerSondage, envoyerPaquetSondage } from "@/lib/sondages/sondage-actions";
import { SONDAGE_DATES_MAX, SONDAGE_DESTINATAIRES_MAX, SONDAGE_MESSAGE_MAX, bilanEnvoiSondage, envoyerParPaquets, jourEcrit, mailSondage } from "@/lib/sondages/sondage-regles";

// Sondage de disponibilités (30/12/2026) : la fenêtre « 📅 Demander les disponibilités ». On choisit le projet et les
// dates, on voit le mail qui va partir (envoi en groupe = on confirme en voyant ce qui part), puis le bilan.
export function DemanderDispos({
  figurantIds,
  projets,
  projetId: projetImpose,
  onDone,
}: {
  figurantIds: string[];
  projets: { id: string; nom: string }[];
  // Depuis une journée de Bookings : le projet est déjà connu.
  projetId?: string;
  onDone?: () => void;
}) {
  const champ = useId();
  const [projetId, setProjetId] = useState(projetImpose ?? (projets.length === 1 ? projets[0].id : ""));
  const [dates, setDates] = useState<Set<string>>(new Set());
  const [message, setMessage] = useState("");
  const [enCours, demarrer] = useTransition();
  const [faits, setFaits] = useState(0);
  const [bilan, setBilan] = useState<{ error?: string; message?: string } | null>(null);
  const n = figurantIds.length;
  const choisies = [...dates].sort();
  const projetNom = projets.find((p) => p.id === projetId)?.nom ?? "le projet";
  const trop = n > SONDAGE_DESTINATAIRES_MAX || choisies.length > SONDAGE_DATES_MAX;
  const apercu = mailSondage("Prénom", projetNom, choisies, "(son lien personnel de réponse)", message);

  function basculer(iso: string) {
    setDates((prev) => {
      const next = new Set(prev);
      if (next.has(iso)) next.delete(iso);
      else next.add(iso);
      return next;
    });
  }

  function envoyer() {
    demarrer(async () => {
      const { error, sondageId, destinataireIds } = await creerSondage({ projetId, dates: choisies, message: message.trim() || null, figurantIds });
      if (error || !sondageId || !destinataireIds) {
        setBilan({ error: error ?? "Demande impossible à créer, réessaie." });
        return;
      }
      const envoi = await envoyerParPaquets(destinataireIds, (paquet) => envoyerPaquetSondage(sondageId, paquet), setFaits);
      setBilan({ message: `${bilanEnvoiSondage(envoi)} Les réponses arrivent dans Bookings, bouton « 📅 Disponibilités ».` });
      onDone?.();
    });
  }

  if (bilan && !bilan.error) {
    return (
      <p role="status" className="text-sm font-semibold text-text">
        {bilan.message}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {!projetImpose && (
        <div className="flex flex-col gap-1">
          <label htmlFor={`${champ}-projet`} className="text-sm font-semibold text-text">
            Pour quel projet ?
          </label>
          <SelectMenu
            id={`${champ}-projet`}
            value={projetId}
            onChange={(e) => setProjetId(e.target.value)}
            disabled={enCours}
            className="rounded-lg border border-border bg-ink px-3 py-2 text-sm outline-none focus:border-coral disabled:opacity-60"
          >
            <option value="" disabled>
              Choisir un projet
            </option>
            {projets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nom}
              </option>
            ))}
          </SelectMenu>
        </div>
      )}
      <div className="flex flex-col gap-1">
        <span className="text-sm font-semibold text-text">Quelles dates ? Clique les jours à demander.</span>
        <MultiDateCalendar selected={dates} onToggle={basculer} />
        <p className="text-sm text-text">
          {choisies.length === 0 ? "Aucune date choisie." : choisies.map(jourEcrit).join(" · ")}
        </p>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${champ}-mot`} className="text-sm font-semibold text-text">
          Un mot à ajouter (facultatif)
        </label>
        <Textarea
          id={`${champ}-mot`}
          value={message}
          maxLength={SONDAGE_MESSAGE_MAX}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Ex. : journée de raccord, mêmes tenues que le 12/01."
          className="min-h-16"
        />
      </div>
      {choisies.length > 0 && (
        <div className="rounded-xl border border-border-strong bg-ink p-3">
          <p className="text-xs font-semibold text-text-muted">Le mail qui partira à chacun, depuis la boîte mail du projet :</p>
          <p className="mt-1 text-sm font-bold text-text">{apercu.sujet}</p>
          <p className="mt-2 whitespace-pre-wrap text-sm text-text">{apercu.corps}</p>
        </div>
      )}
      {trop && (
        <p role="alert" className="text-sm font-semibold text-text">
          ⚠️ Pas plus de {SONDAGE_DESTINATAIRES_MAX} profils et {SONDAGE_DATES_MAX} dates par demande.
        </p>
      )}
      {bilan?.error && (
        <p role="alert" className="text-sm font-semibold text-text">
          ⚠️ {bilan.error}
        </p>
      )}
      <div>
        <Button type="button" disabled={enCours || trop || !projetId || choisies.length === 0} onClick={envoyer}>
          {enCours ? `Envoi en cours… ${faits}/${n} (garde cette page ouverte)` : `📅 Envoyer la demande à ${n} profil${n > 1 ? "s" : ""}`}
        </Button>
      </div>
    </div>
  );
}
