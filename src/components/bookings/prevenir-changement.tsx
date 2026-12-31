"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";
import { Modale } from "@/components/ui/modale";
import { cn } from "@/lib/cn";
import { formatPrenom, nomComplet } from "@/lib/noms";
import { formatHeure } from "@/lib/bookings/convocation";
import { messageChangement, phrasesChangement, type Changement } from "@/lib/bookings/annonce-regles";
import { marquerPrevenus } from "@/lib/bookings/annonce-actions";
import { MOT_DECALAGE_MAX, PHRASE_BIEN_RECU } from "@/lib/bookings/decalage-regles";
import { creerEnvoi, envoyerEnvoiEmail, marquerEnvoiTextos } from "@/lib/messages/envois-actions";
import { mettreEnFileTextos } from "@/lib/textos/actions";
import { telephoneInternational } from "@/lib/textos/telephone";
import { NOM_RACCOURCI } from "@/components/textos/envoyer-textos";

const CHOIX = "border border-border-strong bg-ink px-3 py-2 text-sm font-semibold text-text hover:border-text";
const CHOISI = "border-coral bg-coral text-ink";
const PAQUET = 10;
const n = (x: number, mot: string) => `${x} ${mot}${x > 1 ? "s" : ""}`;

export type PersonneAPrevenir = {
  bookingId: string;
  figurantId: string;
  prenom: string;
  nom: string;
  email: string | null;
  telephone: string | null;
  heure: string | null;
  changement: Changement;
};

type Texto = { destinataireId: string; nom: string; telephone: string; texte: string; figurantId: string; projetId: string };

// « Prévenir » (31/12/2026) : l'heure ou le lieu a changé après la convocation. Un message suivi (« Bien reçu ») redit
// la bonne information ; une fois parti, la carte ne signale plus rien. Rien ne change dans la journée ici.
export function PrevenirChangement({
  personnes,
  lieu,
  projetId,
  date,
  dateLongue,
  projetNom,
  signature,
  publicOrigin,
  onClose,
}: {
  personnes: PersonneAPrevenir[];
  lieu: string | null;
  projetId: string;
  date: string;
  dateLongue: string;
  projetNom: string;
  signature: string;
  publicOrigin: string;
  onClose: () => void;
}) {
  // Figées à l'ouverture : l'envoi rafraîchit la page et les retirerait de la liste en cours de route.
  const [cibles] = useState(personnes);
  const [canal, setCanal] = useState<"email" | "texto">("email");
  const [mot, setMot] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [bilan, setBilan] = useState<string[] | null>(null);
  const [textos, setTextos] = useState<{ envoiId: string; liste: Texto[] } | null>(null);
  const [enCours, demarrer] = useTransition();

  const contact = (p: PersonneAPrevenir) => (canal === "texto" ? telephoneInternational(p.telephone) : p.email);
  const joignables = cibles.filter((p) => contact(p));
  const sans = cibles.filter((p) => !contact(p));
  const message = messageChangement({ dateLongue, changements: cibles.map((p) => p.changement), mot });
  const texteDe = (p: PersonneAPrevenir, lien: string) =>
    `${message.corps
      .replaceAll("{prenom}", formatPrenom(p.prenom))
      .replaceAll("{projet}", projetNom)
      .replaceAll("{heure}", p.heure ? formatHeure(p.heure) : "à confirmer")
      .replaceAll("{lieu}", lieu ?? "à confirmer")
      .replaceAll("{signature}", signature)
      .trimEnd()}\n\n${PHRASE_BIEN_RECU} ${lien}`;
  const exemple = joignables[0] ?? cibles[0];
  const nonJoints = sans.map((p) => `${nomComplet(p)}${p.telephone ? ` (${p.telephone})` : ""}`).join(", ");

  function terminer(partis: number) {
    setBilan([
      `✓ ${canal === "texto" ? "📱 Texto" : "✉️ Mail"} parti à ${n(partis, "personne")}. Le suivi « Bien reçu » est dans l'onglet 💬 Messages de la journée.`,
      ...(partis < joignables.length ? [`⚠️ ${n(joignables.length - partis, "envoi")} en échec : leur carte reste signalée.`] : []),
      ...(sans.length > 0 ? [`⚠️ Pas prévenu·es, à joindre autrement : ${nonJoints}.`] : []),
    ]);
  }

  function envoyer(via: "mail" | "mac" | "iphone") {
    setErreur(null);
    demarrer(async () => {
      const envoi = await creerEnvoi({
        projetId,
        date,
        titre: message.titre,
        sujet: message.sujet,
        corps: message.corps,
        canal,
        avecAccuse: true,
        destinataires: joignables.map((p) => ({
          figurantId: p.figurantId,
          bookingId: p.bookingId,
          annonce: { ...(message.heure && p.heure ? { heure: p.heure } : {}), ...(message.lieu && lieu ? { lieu } : {}) },
        })),
      });
      if (envoi.error || !envoi.envoiId || !envoi.tokens) {
        setErreur(envoi.error ?? "Message impossible à préparer.");
        return;
      }
      const lien = (p: PersonneAPrevenir) => `${publicOrigin}/recu/${envoi.tokens![p.figurantId].token}`;
      if (via === "mail") {
        let partis = 0;
        for (let i = 0; i < joignables.length; i += PAQUET) {
          const res = await envoyerEnvoiEmail(
            envoi.envoiId,
            joignables.slice(i, i + PAQUET).map((p) => ({
              destinataireId: envoi.tokens![p.figurantId].id,
              figurantId: p.figurantId,
              bookingId: p.bookingId,
              email: p.email,
              sujet: message.sujet,
              corps: texteDe(p, lien(p)),
            }))
          );
          partis += res.envoyes;
          if (res.error) {
            setErreur(res.error);
            break;
          }
        }
        terminer(partis);
        return;
      }
      const liste = joignables.map((p) => ({
        destinataireId: envoi.tokens![p.figurantId].id,
        nom: nomComplet(p),
        telephone: telephoneInternational(p.telephone)!,
        texte: texteDe(p, lien(p)),
        figurantId: p.figurantId,
        projetId,
      }));
      if (via === "iphone") {
        // Le presse-papiers de l'iPhone exige un clic direct : un bouton lance le raccourci à l'étape suivante.
        setTextos({ envoiId: envoi.envoiId, liste });
        return;
      }
      const file = await mettreEnFileTextos(liste);
      if (file.error || file.enFile === 0) {
        setErreur(file.error ?? "Aucun texto n'a pu être mis en file.");
        return;
      }
      const suivi = await marquerEnvoiTextos(envoi.envoiId, liste.map((t) => t.destinataireId));
      if (suivi.error) setErreur(suivi.error);
      terminer(liste.length);
    });
  }

  function lancerIphone() {
    if (!textos) return;
    navigator.clipboard
      .writeText(JSON.stringify({ messages: textos.liste.map((t) => ({ tel: t.telephone, texte: t.texte })) }))
      .then(() => {
        window.location.href = `shortcuts://run-shortcut?name=${encodeURIComponent(NOM_RACCOURCI)}`;
        demarrer(async () => {
          const suivi = await marquerEnvoiTextos(textos.envoiId, textos.liste.map((t) => t.destinataireId));
          if (suivi.error) setErreur(suivi.error);
          terminer(textos.liste.length);
        });
      })
      .catch(() => setErreur("Impossible de copier la liste sur cet appareil : réessaie depuis ton Mac, ou par mail."));
  }

  function dejaPrevenus() {
    setErreur(null);
    demarrer(async () => {
      const res = await marquerPrevenus(projetId, cibles.map((p) => p.bookingId));
      if (res.error) setErreur(res.error);
      else onClose();
    });
  }

  return (
    <Modale titre="⚠️ Prévenir du changement" sousTitre={`${dateLongue} · ${n(cibles.length, "personne")}`} large bloquee={enCours} onClose={onClose}>
      <div className="flex flex-col gap-4">
        {erreur && (
          <p role="alert" className="text-sm font-semibold text-text">
            ⚠️ {erreur}
          </p>
        )}
        {bilan ? (
          <div role="status" className="flex flex-col gap-2">
            {bilan.map((l) => (
              <p key={l} className="text-sm font-semibold text-text">
                {l}
              </p>
            ))}
          </div>
        ) : textos ? (
          <div className="flex flex-col items-start gap-3">
            <p className="text-sm font-semibold text-text">Dernier geste : lance l&apos;envoi de {n(textos.liste.length, "texto")} depuis ton iPhone.</p>
            <Button type="button" disabled={enCours} onClick={lancerIphone}>
              📱 Lancer l&apos;envoi des textos
            </Button>
          </div>
        ) : (
          <>
            <ul className="flex max-h-56 flex-col gap-1.5 overflow-y-auto rounded-xl border border-border-strong bg-ink p-3 text-sm text-text">
              {cibles.map((p) => (
                <li key={p.bookingId}>
                  <strong className="font-bold">{nomComplet(p)}</strong> — {phrasesChangement(p.changement).join(" · ")}
                </li>
              ))}
            </ul>
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold text-text">Prévenir par</span>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Canal du message">
                <button type="button" aria-pressed={canal === "email"} onClick={() => setCanal("email")} className={cn(CHOIX, canal === "email" && CHOISI)}>
                  ✉️ Mail
                </button>
                <button type="button" aria-pressed={canal === "texto"} onClick={() => setCanal("texto")} className={cn(CHOIX, canal === "texto" && CHOISI)}>
                  📱 Texto
                </button>
              </div>
              {sans.length > 0 && (
                <p role="alert" className="text-sm font-semibold text-text">
                  ⚠️ Sans {canal === "texto" ? "numéro de portable" : "email"}, à prévenir autrement : {nonJoints}.
                </p>
              )}
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="mot-changement" className="text-sm font-semibold text-text">
                Un mot à ajouter (facultatif)
              </label>
              <Textarea id="mot-changement" value={mot} maxLength={MOT_DECALAGE_MAX} onChange={(e) => setMot(e.target.value)} placeholder="Ex. : désolés pour ce changement tardif." className="min-h-14" />
            </div>
            <div className="rounded-xl border border-border-strong bg-ink p-3">
              <p className="text-xs font-semibold text-text-muted">Le message que recevra {nomComplet(exemple)} :</p>
              {canal === "email" && <p className="mt-1 text-sm font-bold text-text">{message.sujet}</p>}
              <p className="mt-2 whitespace-pre-wrap text-sm text-text">{texteDe(exemple, "(son lien « Bien reçu »)")}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {canal === "email" ? (
                <Button type="button" disabled={enCours || joignables.length === 0} onClick={() => envoyer("mail")}>
                  {enCours ? "Envoi…" : `✉️ Prévenir ${n(joignables.length, "personne")} par mail`}
                </Button>
              ) : (
                <>
                  <Button type="button" disabled={enCours || joignables.length === 0} onClick={() => envoyer("mac")}>
                    {enCours ? "Envoi…" : `💻 Prévenir ${n(joignables.length, "personne")} depuis mon Mac`}
                  </Button>
                  <Button type="button" variant="secondary" disabled={enCours || joignables.length === 0} onClick={() => envoyer("iphone")}>
                    📱 Depuis mon iPhone
                  </Button>
                </>
              )}
              <Button type="button" variant="secondary" disabled={enCours} onClick={dejaPrevenus}>
                ✓ Déjà prévenu·e{cibles.length > 1 ? "s" : ""}
              </Button>
            </div>
            <p className="text-sm text-text">« Déjà prévenu·e » n&apos;envoie rien : la carte arrête simplement de le signaler.</p>
          </>
        )}
      </div>
    </Modale>
  );
}
