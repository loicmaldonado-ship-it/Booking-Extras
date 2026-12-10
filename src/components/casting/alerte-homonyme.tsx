"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Modale } from "@/components/ui/modale";
import { formatNom, formatPrenom } from "@/lib/noms";
import { ecarterHomonyme, fusionnerHomonyme } from "@/lib/casting/homonymes-actions";
import type { Homonymes, ProfilHomonyme } from "@/lib/casting/homonymes";

const BOUTON =
  "rounded-full border-2 border-border-strong bg-ink px-3 py-1 text-sm font-semibold text-text hover:border-coral disabled:opacity-50";

const details = (p: ProfilHomonyme) => [p.age != null ? `${p.age} ans` : null, p.ville].filter(Boolean).join(", ");

// Carte du Casting : la fiche (sans compte) porte le même nom qu'un profil de la base. Deux réponses possibles, la
// fusion demandant une confirmation ; rien n'est jamais fusionné tout seul.
export function AlerteHomonyme({ homonymes }: { homonymes: Homonymes }) {
  const [aConfirmer, setAConfirmer] = useState<ProfilHomonyme | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, lancer] = useTransition();
  const router = useRouter();

  const agir = (action: () => Promise<{ error?: string }>) =>
    lancer(async () => {
      setErreur(null);
      const resultat = await action();
      if (resultat.error) return setErreur(resultat.error);
      setAConfirmer(null);
      router.refresh();
    });

  return (
    <div className="flex flex-col gap-2 rounded-xl border-2 border-border-strong bg-ink p-2.5 text-sm text-text" role="note">
      <p className="font-semibold">⚠️ Même nom qu&apos;un profil de la base</p>
      {homonymes.profils.map((p) => (
        <div key={p.id} className="flex flex-col gap-1.5">
          <p>
            <a href={`/figurants/${p.id}`} target="_blank" rel="noreferrer" className="font-semibold underline">
              {formatPrenom(p.prenom)} {formatNom(p.nom)}
            </a>
            {details(p) ? ` (${details(p)})` : ""}
          </p>
          <div className="flex flex-wrap gap-2">
            {homonymes.peutFusionner && (
              <button type="button" className={BOUTON} disabled={enCours} onClick={() => { setErreur(null); setAConfirmer(p); }}>
                ✓ C&apos;est la même personne
              </button>
            )}
            <button type="button" className={BOUTON} disabled={enCours} onClick={() => agir(() => ecarterHomonyme(homonymes.ficheId, p.id))}>
              ✕ Ce n&apos;est pas elle
            </button>
          </div>
        </div>
      ))}
      {!homonymes.peutFusionner && <p className="text-text-muted">La fusion des deux fiches se fait par ta cheffe de casting.</p>}
      {erreur && !aConfirmer && <p role="alert" className="font-semibold text-danger">{erreur}</p>}
      {aConfirmer && (
        <Modale
          titre="Réunir les deux fiches ?"
          sousTitre={`${formatPrenom(aConfirmer.prenom)} ${formatNom(aConfirmer.nom)}${details(aConfirmer) ? ` (${details(aConfirmer)})` : ""}`}
          onClose={() => setAConfirmer(null)}
          bloquee={enCours}
        >
          <div className="flex flex-col gap-3 text-sm text-text">
            <p>
              Il ne restera qu&apos;une fiche : le profil de la base, avec son compte et ses photos. Le rôle, les photos et vidéos
              de casting et l&apos;agent de la fiche proposée y sont rattachés. La fiche proposée disparaît.
            </p>
            <p>
              Les autres équipes continuent de voir ce profil dans la base, sans ton casting, son agent ni sa page d&apos;agence.
              Sa bande démo, elle, rejoint sa fiche et devient visible de toutes les équipes.
            </p>
            <p className="font-semibold">On ne peut pas revenir en arrière.</p>
            {erreur && <p role="alert" className="font-semibold text-danger">{erreur}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" type="button" onClick={() => setAConfirmer(null)} disabled={enCours}>
                Annuler
              </Button>
              <Button type="button" disabled={enCours} onClick={() => agir(() => fusionnerHomonyme(homonymes.ficheId, aConfirmer.id))}>
                {enCours ? "Un instant…" : "Réunir les deux fiches"}
              </Button>
            </div>
          </div>
        </Modale>
      )}
    </div>
  );
}
