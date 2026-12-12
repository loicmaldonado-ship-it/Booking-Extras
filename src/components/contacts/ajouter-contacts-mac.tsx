"use client";

import Link from "@/components/ui/lien";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Modale } from "@/components/ui/modale";
import { ajouterAuxContactsMac, apercuContactsMac, etatContactsMac, type EtatContactsMac } from "@/lib/contacts/actions";
import type { DemandeContacts } from "@/lib/contacts/sources";

type Apercu = { groupe: string; nombre: number; sansContact: number; etat: EtatContactsMac };

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;

// « 📇 Ajouter à mes contacts » : range la sélection dans l'app Contacts du Mac où tourne le relais (création ou mise à
// jour sans doublon, groupe du projet), puis sur l'iPhone par iCloud. Une fenêtre montre qui et où avant de confirmer.
export function AjouterContactsMac({
  demande,
  libelle = "📇 Ajouter à mes contacts",
  disabled = false,
  taille,
  superposee = false,
}: {
  // Une fonction est lue au clic (la sélection du moment) ; un objet sert depuis une page serveur (une fiche).
  demande: DemandeContacts | (() => DemandeContacts);
  libelle?: string;
  disabled?: boolean;
  taille?: "petit";
  // Ouverte depuis l'aperçu 👁️ d'un profil : la fenêtre passe devant.
  superposee?: boolean;
}) {
  const [ouverte, setOuverte] = useState(false);
  const [apercu, setApercu] = useState<Apercu | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [fait, setFait] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [demandeFigee, setDemandeFigee] = useState<DemandeContacts | null>(null);

  function ouvrir() {
    const d = typeof demande === "function" ? demande() : demande;
    setDemandeFigee(d);
    setApercu(null);
    setErreur(null);
    setFait(null);
    setOuverte(true);
    startTransition(async () => {
      const [a, etat] = await Promise.all([apercuContactsMac(d), etatContactsMac()]);
      if ("error" in etat) return setErreur(etat.error);
      if (a.error || !a.groupe || !a.nombre) return setErreur(a.error ?? "Impossible de préparer les contacts.");
      setApercu({ groupe: a.groupe, nombre: a.nombre, sansContact: a.sansContact ?? 0, etat });
    });
  }

  function confirmer() {
    if (!demandeFigee || !apercu) return;
    startTransition(async () => {
      const res = await ajouterAuxContactsMac(demandeFigee);
      if (res.error || !res.nombre) return setErreur(res.error ?? "Impossible de préparer les contacts.");
      setFait(
        apercu.etat.relaisActif
          ? `${pluriel(res.nombre, "contact")} envoyé${res.nombre > 1 ? "s" : ""} à ton Mac : ils seront dans Contacts d'ici une minute, puis sur ton iPhone.`
          : `${pluriel(res.nombre, "contact")} en attente : ton Mac ne répond pas en ce moment, ils seront rangés dès qu'il sera allumé (relais actif).`
      );
    });
  }

  const etat = apercu?.etat;
  const bloque = !!etat && (etat.sansRelais || etat.relaisAncien);

  return (
    <>
      <Button type="button" variant="secondary" taille={taille} disabled={disabled} onClick={ouvrir}>
        {libelle}
      </Button>
      {ouverte && (
        <Modale titre="Ajouter à mes contacts" sousTitre="Dans l'app Contacts de ton Mac, puis sur ton iPhone (iCloud)" onClose={() => setOuverte(false)} bloquee={pending} superposee={superposee}>
          <div className="flex flex-col gap-3 text-sm">
            {pending && !apercu && !erreur && <p className="text-text-muted">Préparation…</p>}
            {erreur && (
              <p role="alert" className="font-medium text-danger">
                {erreur}
              </p>
            )}
            {apercu && !fait && (
              <>
                <p>
                  <strong>{pluriel(apercu.nombre, "personne")}</strong> dans le groupe <strong>« {apercu.groupe} »</strong>.
                </p>
                <p className="text-text-muted">
                  Quelqu&apos;un qui est déjà dans tes contacts (même numéro, sinon même email) est mis à jour, jamais en double : son
                  nom n&apos;est pas changé, le rôle ou la journée s&apos;ajoute en note.
                  {apercu.sansContact > 0 && ` ${pluriel(apercu.sansContact, "profil")} sans téléphone ni email, ignoré${apercu.sansContact > 1 ? "s" : ""}.`}
                </p>
                {etat?.sansRelais && (
                  <p role="alert" className="font-medium text-danger">
                    Pas encore de relais sur ton Mac. Installe-le depuis{" "}
                    <Link href="/mon-compte" className="underline">
                      Mon compte → Textos
                    </Link>{" "}
                    (une commande à coller dans le Terminal), puis reviens ici.
                  </p>
                )}
                {etat?.relaisAncien && (
                  <p role="alert" className="font-medium text-danger">
                    Ton relais Mac doit être mis à jour pour ranger les contacts : dans{" "}
                    <Link href="/mon-compte" className="underline">
                      Mon compte → Textos
                    </Link>
                    , génère une nouvelle commande d&apos;installation et colle-la dans le Terminal du Mac. Ça peut prendre une minute
                    avant que le site voie le nouveau relais.
                  </p>
                )}
                {etat && !bloque && !etat.relaisActif && (
                  <p className="font-medium">⚠️ Ton Mac ne répond pas en ce moment : les contacts attendront qu&apos;il soit allumé.</p>
                )}
                {etat && etat.erreurs > 0 && etat.derniereErreur && (
                  <p className="font-medium text-danger">Dernier problème sur le Mac : {etat.derniereErreur}</p>
                )}
                <div className="flex flex-wrap gap-2">
                  <Button type="button" disabled={pending || bloque} onClick={confirmer}>
                    {pending ? "Envoi…" : `Ajouter ${pluriel(apercu.nombre, "contact")}`}
                  </Button>
                  <Button type="button" variant="secondary" disabled={pending} onClick={() => setOuverte(false)}>
                    Annuler
                  </Button>
                </div>
              </>
            )}
            {fait && (
              <>
                <p role="status" className="font-medium">
                  ✅ {fait}
                </p>
                <div>
                  <Button type="button" variant="secondary" onClick={() => setOuverte(false)}>
                    Fermer
                  </Button>
                </div>
              </>
            )}
          </div>
        </Modale>
      )}
    </>
  );
}
