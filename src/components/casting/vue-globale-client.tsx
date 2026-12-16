"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Modale } from "@/components/ui/modale";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/field";
import { formatDateLong, formatDayMonth } from "@/lib/format-date";
import { dateLimitePassee } from "@/lib/casting/date-limite";
import { dateRappelParDefaut } from "@/lib/casting/vue-globale";
import { defaultCastingRappelMessage } from "@/lib/casting/message-template";
import { envoyerRappelSelftape, type ResultatRappel } from "@/lib/casting/rappel-actions";

const RAFRAICHIR_MS = 30_000;

// La vue globale se met à jour toute seule pendant qu'elle est affichée (les collègues avancent en même temps).
export function RafraichirAuto() {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, RAFRAICHIR_MS);
    return () => clearInterval(id);
  }, [router]);
  return <span className="whitespace-nowrap">Mise à jour toute seule toutes les 30 s.</span>;
}

type Personne = {
  entryId: string;
  nom: string;
  joignable: boolean;
  viaAgent: boolean;
  rappelLe: string | null;
  rappels: number;
  ouvertJusquau: string | null;
};

// Rappel aux personnes d'un rôle qui n'ont pas encore envoyé leur selftape : leur lien est rouvert jusqu'à la date
// choisie (même si la date du rôle est passée), puis le message part par mail avec le lien de chacun·e.
export function RappelSelftape({
  role,
  personnes,
  libelle,
  superposee = false,
  onEnvoye,
}: {
  role: { id: string; nom: string; dateLimite: string | null };
  personnes: Personne[];
  // Fiche rapide d'un profil : bouton « Relancer pour sa selftape », fenêtre par-dessus la fiche.
  libelle?: string;
  superposee?: boolean;
  onEnvoye?: () => void;
}) {
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const [etape, setEtape] = useState<"ecrire" | "confirmer" | "fait">("ecrire");
  const [choisis, setChoisis] = useState<Set<string>>(new Set());
  const [dateLimite, setDateLimite] = useState("");
  const [sujet, setSujet] = useState("");
  const [corps, setCorps] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [resultats, setResultats] = useState<ResultatRappel[]>([]);
  const [enCours, startTransition] = useTransition();
  const aujourdhui = new Date().toISOString().slice(0, 10);
  const joignables = personnes.filter((p) => p.joignable);
  const close = dateLimitePassee(role.dateLimite);

  function ouvrir() {
    setEtape("ecrire");
    setChoisis(new Set(joignables.map((p) => p.entryId)));
    setDateLimite(dateRappelParDefaut(role.dateLimite, aujourdhui));
    setSujet("Rappel : votre selftape pour « {role} »");
    setCorps(defaultCastingRappelMessage(!!role.dateLimite));
    setErreur(null);
    setResultats([]);
    setOuvert(true);
  }

  function fermer() {
    if (enCours) return;
    setOuvert(false);
    if (etape === "fait") {
      router.refresh();
      onEnvoye?.();
    }
  }

  function basculer(id: string) {
    setChoisis((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function continuer() {
    setErreur(null);
    if (choisis.size === 0) return setErreur("Coche au moins une personne.");
    if (!corps.includes("{lien}")) return setErreur("Garde {lien} dans le message : c'est le lien d'envoi de chaque personne.");
    if (role.dateLimite && (!dateLimite || dateLimite < aujourdhui)) return setErreur("Choisis une date limite à partir d'aujourd'hui.");
    setEtape("confirmer");
  }

  function envoyer() {
    setErreur(null);
    startTransition(async () => {
      try {
        const r = await envoyerRappelSelftape({
          roleId: role.id,
          entryIds: [...choisis],
          dateLimite: role.dateLimite ? dateLimite : null,
          sujet,
          corps,
        });
        if (r.error) {
          setErreur(r.error);
          setResultats(r.resultats);
          setEtape(r.resultats.length ? "fait" : "ecrire");
          return;
        }
        setResultats(r.resultats);
        setEtape("fait");
      } catch {
        setErreur("La connexion a été coupée pendant l'envoi : certain·es ont peut-être déjà reçu le rappel. Recharge la page avant de renvoyer.");
        setEtape("fait");
      }
    });
  }

  const choisiesNoms = personnes.filter((p) => choisis.has(p.entryId));
  const reussis = resultats.filter((r) => !r.error);
  const rates = resultats.filter((r) => r.error);
  const rouvre = !!role.dateLimite && dateLimite > role.dateLimite;

  return (
    <>
      <Button type="button" variant="secondary" taille="petit" onClick={ouvrir}>
        {libelle ?? `🔔 Relancer ${personnes.length === 1 ? "1 personne" : `les ${personnes.length}`}`}
      </Button>
      {ouvert && (
        <Modale
          titre={`🔔 Rappel de selftape · ${role.nom}`}
          sousTitre={personnes.length > 1 ? `${personnes.length} personnes n'ont pas encore envoyé leur selftape` : "1 personne n'a pas encore envoyé sa selftape"}
          onClose={fermer}
          bloquee={enCours}
          large
          superposee={superposee}
        >
          {etape === "ecrire" && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold">À qui</span>
                  <Button
                    type="button"
                    variant="ghost"
                    taille="petit"
                    onClick={() => setChoisis(choisis.size === joignables.length ? new Set() : new Set(joignables.map((p) => p.entryId)))}
                  >
                    {choisis.size === joignables.length ? "Tout décocher" : "Tout cocher"}
                  </Button>
                </div>
                <ul className="flex max-h-60 flex-col divide-y divide-border overflow-y-auto rounded-xl border border-border-strong">
                  {personnes.map((p) => (
                    <li key={p.entryId}>
                      <label className={`flex items-start gap-3 px-3 py-2 ${p.joignable ? "cursor-pointer" : "opacity-60"}`}>
                        <input
                          type="checkbox"
                          className="mt-1"
                          checked={choisis.has(p.entryId)}
                          disabled={!p.joignable}
                          onChange={() => basculer(p.entryId)}
                        />
                        <span className="flex flex-col">
                          <span className="text-sm font-medium">{p.nom}</span>
                          <span className="text-xs text-text-muted">
                            {!p.joignable
                              ? "Pas d'email ni d'agent : rappel impossible"
                              : [
                                  p.viaAgent ? "par son agent" : null,
                                  p.rappelLe ? `déjà relancé·e le ${formatDayMonth(p.rappelLe)}${p.rappels > 1 ? ` (${p.rappels} fois)` : ""}` : "jamais relancé·e",
                                  p.ouvertJusquau
                                    ? dateLimitePassee(p.ouvertJusquau)
                                      ? `lien fermé depuis le ${formatDayMonth(p.ouvertJusquau)}`
                                      : `lien ouvert jusqu'au ${formatDayMonth(p.ouvertJusquau)}`
                                    : null,
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                          </span>
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>

              {role.dateLimite ? (
                <div className="flex flex-col gap-1">
                  <Label htmlFor={`rappel-date-${role.id}`}>Leur lien reste ouvert jusqu&apos;au (inclus)</Label>
                  <Input
                    id={`rappel-date-${role.id}`}
                    type="date"
                    min={aujourdhui}
                    value={dateLimite}
                    onChange={(e) => setDateLimite(e.target.value)}
                    className="w-48"
                  />
                  <span className="text-xs text-text-muted">
                    {close
                      ? `L'envoi du rôle est clos depuis le ${formatDayMonth(role.dateLimite)} : il se rouvre seulement pour les personnes relancées.`
                      : `Date du rôle : ${formatDayMonth(role.dateLimite)}. Une date plus tardive ne change rien pour les autres.`}
                  </span>
                </div>
              ) : (
                <p className="text-xs text-text-muted">Ce rôle n&apos;a pas de date limite : le lien de chacun·e est déjà ouvert.</p>
              )}

              <div className="flex flex-col gap-1">
                <Label htmlFor={`rappel-sujet-${role.id}`}>Sujet</Label>
                <Input id={`rappel-sujet-${role.id}`} value={sujet} onChange={(e) => setSujet(e.target.value)} />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor={`rappel-corps-${role.id}`}>Message</Label>
                <Textarea id={`rappel-corps-${role.id}`} rows={9} value={corps} onChange={(e) => setCorps(e.target.value)} />
                <span className="text-xs text-text-muted">
                  {"{prenom}"}, {"{lien}"} et {"{deadline}"} sont remplacés pour chaque personne (son prénom, son lien d&apos;envoi, sa
                  date limite). Envoi par mail, agent en copie.
                </span>
              </div>
              {erreur && <p className="text-sm font-medium text-danger">{erreur}</p>}
              <div className="flex justify-end gap-2">
                <Button type="button" variant="secondary" onClick={fermer}>
                  Annuler
                </Button>
                <Button type="button" onClick={continuer} disabled={choisis.size === 0}>
                  Continuer · {choisis.size} personne{choisis.size > 1 ? "s" : ""}
                </Button>
              </div>
            </div>
          )}

          {etape === "confirmer" && (
            <div className="flex flex-col gap-4">
              <p className="text-base font-semibold">
                Envoyer le rappel à {choisis.size} personne{choisis.size > 1 ? "s" : ""} ?
              </p>
              <p className="text-sm text-text-muted">{choisiesNoms.map((p) => p.nom).join(", ")}</p>
              {role.dateLimite && (
                <p className="text-sm">
                  {rouvre
                    ? `Leur lien sera ouvert jusqu'au ${formatDateLong(dateLimite)} inclus.`
                    : `Leur lien reste ouvert jusqu'au ${formatDateLong(role.dateLimite)} inclus (date du rôle).`}
                </p>
              )}
              {erreur && <p className="text-sm font-medium text-danger">{erreur}</p>}
              <div className="flex justify-end gap-2">
                <Button type="button" variant="secondary" onClick={() => setEtape("ecrire")} disabled={enCours}>
                  Modifier
                </Button>
                <Button type="button" onClick={envoyer} disabled={enCours}>
                  {enCours ? "Envoi…" : "Confirmer l'envoi"}
                </Button>
              </div>
            </div>
          )}

          {etape === "fait" && (
            <div className="flex flex-col gap-3">
              {reussis.length > 0 && (
                <p className="text-sm font-semibold">
                  ✓ Rappel envoyé à {reussis.length} personne{reussis.length > 1 ? "s" : ""} : {reussis.map((r) => r.nom).join(", ")}
                </p>
              )}
              {rates.length > 0 && (
                <ul className="flex flex-col gap-1 text-sm">
                  {rates.map((r) => (
                    <li key={r.entryId}>
                      ✗ {r.nom} : {r.error}
                    </li>
                  ))}
                </ul>
              )}
              {erreur && <p className="text-sm font-medium text-danger">{erreur}</p>}
              <div className="flex justify-end">
                <Button type="button" onClick={fermer}>
                  Fermer
                </Button>
              </div>
            </div>
          )}
        </Modale>
      )}
    </>
  );
}
