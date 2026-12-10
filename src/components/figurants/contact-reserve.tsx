"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Modale } from "@/components/ui/modale";
import { reserverContactProfil } from "@/lib/figurants/sensibles-actions";

// Profil sensible : bouton de la fiche, montré aux seuls comptes désignés. Réserver = le contact quitte la fiche
// pour une table qu'eux seuls lisent ; rendre = il y revient. Une fenêtre de confirmation dans les deux sens.
export function ContactReserve({ figurantId, nom, reserve }: { figurantId: string; nom: string; reserve: boolean }) {
  const [ouvert, setOuvert] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, lancer] = useTransition();
  const router = useRouter();

  const valider = () =>
    lancer(async () => {
      setErreur(null);
      const resultat = await reserverContactProfil(figurantId, !reserve);
      if (resultat.error) return setErreur(resultat.error);
      setOuvert(false);
      router.refresh();
    });

  return (
    <>
      <Button variant="secondary" type="button" onClick={() => { setErreur(null); setOuvert(true); }}>
        {reserve ? "🔓 Rendre le contact visible" : "🔒 Réserver le contact"}
      </Button>
      {ouvert && (
        <Modale titre={reserve ? "Rendre le contact visible ?" : "Réserver le contact ?"} sousTitre={nom} onClose={() => setOuvert(false)} bloquee={enCours}>
          <div className="flex flex-col gap-3 text-sm text-text">
            {reserve ? (
              <p>
                L&apos;email, le téléphone, l&apos;adresse et le mail Myrole reviennent sur la fiche : toute personne qui voit ce
                profil les verra de nouveau.
              </p>
            ) : (
              <>
                <p>
                  L&apos;email, le téléphone, l&apos;adresse et le mail Myrole de ce profil ne seront plus visibles que de Loïc,
                  Mathieu, Marie et Jodie. Pour tous les autres comptes, sur tous les écrans, la fiche n&apos;a plus de contact.
                </p>
                <p>Ce profil ne pourra pas avoir de compte sur le site. Vous quatre pouvez toujours lui écrire depuis le site.</p>
              </>
            )}
            {erreur && <p role="alert" className="font-semibold text-danger">{erreur}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" type="button" onClick={() => setOuvert(false)} disabled={enCours}>
                Annuler
              </Button>
              <Button type="button" onClick={valider} disabled={enCours}>
                {enCours ? "Un instant…" : reserve ? "Rendre visible" : "Réserver le contact"}
              </Button>
            </div>
          </div>
        </Modale>
      )}
    </>
  );
}
