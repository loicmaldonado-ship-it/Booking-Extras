"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Modale } from "@/components/ui/modale";
import { useConfirmation } from "@/components/ui/confirmation";
import { AddToJourneeBar } from "@/components/bookings/add-to-journee-bar";
import { nomComplet } from "@/lib/noms";
import { envoyerPaquetSondage, lireSondages, supprimerSondage } from "@/lib/sondages/sondage-actions";
import { bilanEnvoiSondage, envoyerParPaquets, jourEcrit, reponsesParDate, resumeSondage, titreSondage, type DestinataireSondage, type Sondage } from "@/lib/sondages/sondage-regles";

const jour = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Paris" });
const noms = (liste: DestinataireSondage[]) => liste.map((d) => nomComplet(d)).join(", ");

// Sondage de disponibilités (30/12/2026) : bouton « 📅 Disponibilités » du bandeau Bookings. Il ouvre les demandes du
// projet et leurs réponses, rangées par date (« Mercredi 14/01/2027 : 6 disponibles »), avec de quoi ajouter les
// disponibles à une journée, relancer les silencieux ou retirer la demande. Lu à l'ouverture seulement.
export function BoutonSondages({ projetId, projetNom }: { projetId: string; projetNom: string }) {
  const { confirmer, fenetre } = useConfirmation();
  const [ouverte, setOuverte] = useState(false);
  const [sondages, setSondages] = useState<Sondage[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  // Disponibles d'une date qu'on est en train d'ajouter à une journée.
  const [ajout, setAjout] = useState<{ date: string; ids: string[] } | null>(null);

  function lire() {
    demarrer(async () => {
      const res = await lireSondages(projetId);
      if (res.error) setErreur(res.error);
      else setSondages(res.sondages ?? []);
    });
  }

  function ouvrir() {
    setOuverte(true);
    setSondages(null);
    setErreur(null);
    setInfo(null);
    setAjout(null);
    lire();
  }

  function relancer(s: Sondage) {
    const ids = reponsesParDate(s).sansReponse.map((d) => d.id);
    setInfo("Envoi en cours… garde cette page ouverte.");
    demarrer(async () => {
      const envoi = await envoyerParPaquets(ids, (paquet) => envoyerPaquetSondage(s.id, paquet), (faits) => setInfo(`Envoi en cours… ${faits}/${ids.length} (garde cette page ouverte)`));
      setInfo(bilanEnvoiSondage(envoi));
      const relu = await lireSondages(projetId);
      if (!relu.error) setSondages(relu.sondages ?? []);
    });
  }

  async function supprimer(s: Sondage) {
    const ok = await confirmer({
      titre: `Retirer la demande du ${titreSondage(s.dates)} ?`,
      detail: "Ses réponses disparaissent de cette fenêtre et les liens envoyés ne marchent plus. Les indisponibilités déjà notées sur les fiches restent.",
      bouton: "Oui, retirer la demande",
    });
    if (!ok) return;
    demarrer(async () => {
      const res = await supprimerSondage(s.id);
      if (res.error) setInfo(`⚠️ ${res.error}`);
      else setSondages((liste) => (liste ?? []).filter((x) => x.id !== s.id));
    });
  }

  return (
    <>
      <Button type="button" variant="secondary" onClick={ouvrir}>
        📅 Disponibilités
      </Button>
      {fenetre}
      {ouverte && (
        <Modale titre="📅 Disponibilités demandées" sousTitre={projetNom} large onClose={() => setOuverte(false)}>
          {ajout ? (
            <div className="flex flex-col gap-3">
              <div>
                <Button type="button" variant="secondary" onClick={() => setAjout(null)}>
                  ← Retour aux réponses
                </Button>
              </div>
              <p className="text-sm font-semibold text-text">
                {ajout.ids.length} disponible{ajout.ids.length > 1 ? "s" : ""} le {jourEcrit(ajout.date)} : choisis la date, la fonction et le cachet.
              </p>
              <AddToJourneeBar figurantIds={ajout.ids} projets={[{ id: projetId, nom: projetNom }]} />
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <p className="text-sm text-text">
                Pour demander des disponibilités : coche des profils dans la Base Profils (ou ouvre une de tes listes), puis{" "}
                <strong className="font-bold">📅 Demander les disponibilités</strong>.
              </p>
              {erreur && (
                <p role="alert" className="text-sm font-semibold text-text">
                  ⚠️ {erreur}
                </p>
              )}
              {info && (
                <p role="status" className="text-sm font-semibold text-text">
                  {info}
                </p>
              )}
              {!sondages && !erreur && <p className="text-sm text-text-muted">Lecture des réponses…</p>}
              {sondages && sondages.length === 0 && <p className="liste-vide text-sm text-text">Aucune demande de disponibilités pour ce projet.</p>}
              {(sondages ?? []).map((s) => {
                const { parDate, sansReponse } = reponsesParDate(s);
                return (
                  <section key={s.id} aria-label={`Demande du ${titreSondage(s.dates)}`} className="flex flex-col gap-3 rounded-2xl border border-border-strong bg-ink p-4">
                    <header className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-base font-bold text-text">{titreSondage(s.dates)}</h3>
                      <span className="text-sm font-semibold text-text">
                        {resumeSondage(s)} · envoyée le {jour.format(new Date(s.createdAt))}
                      </span>
                    </header>
                    {parDate.map((d) => (
                      <div key={d.date} className="flex flex-col gap-1 border-t border-border pt-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-bold text-text">
                            {jourEcrit(d.date)} : {d.disponibles.length} disponible{d.disponibles.length > 1 ? "s" : ""}
                          </p>
                          {d.disponibles.length > 0 && (
                            <Button type="button" variant="secondary" onClick={() => setAjout({ date: d.date, ids: d.disponibles.map((x) => x.figurantId) })}>
                              ＋ Ajouter à une journée ({d.disponibles.length})
                            </Button>
                          )}
                        </div>
                        {d.disponibles.length > 0 && <p className="text-sm text-text">✓ Disponibles : {noms(d.disponibles)}</p>}
                        {d.indisponibles.length > 0 && <p className="text-sm text-text-muted">✕ Pas disponibles : {noms(d.indisponibles)}</p>}
                      </div>
                    ))}
                    {sansReponse.length > 0 && (
                      <div className="flex flex-col gap-1 border-t border-border pt-3">
                        <p className="text-sm text-text">
                          <strong className="font-bold">⏳ Sans réponse ({sansReponse.length})</strong> : {noms(sansReponse)}
                        </p>
                        {sansReponse.some((d) => d.erreur || !d.envoyeLe) && (
                          <p className="text-sm font-semibold text-text">
                            ⚠️ Mail pas parti : {sansReponse.filter((d) => d.erreur || !d.envoyeLe).map((d) => `${nomComplet(d)} (${d.erreur ?? "envoi interrompu"})`).join(", ")}
                          </p>
                        )}
                      </div>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {sansReponse.length > 0 && (
                        <Button type="button" variant="secondary" disabled={enCours} onClick={() => relancer(s)}>
                          {sansReponse.length > 1 ? `🔔 Relancer les ${sansReponse.length} sans réponse` : "🔔 Relancer la personne sans réponse"}
                        </Button>
                      )}
                      <Button type="button" variant="ghost" disabled={enCours} onClick={() => void supprimer(s)}>
                        🗑 Retirer la demande
                      </Button>
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </Modale>
      )}
    </>
  );
}
