"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { AddToCastingBar } from "@/components/casting/add-to-casting-bar";
import { Button } from "@/components/ui/button";
import { Modale } from "@/components/ui/modale";
import { castingsDuProfil, projetsPourEnvoi } from "@/lib/projets/choix-actions";

type Envoi = { projet: string; role: string; categorie: string | null };
const CATEGORIE: Record<string, string> = { role: "rôle", silhouette: "silhouette", doublure: "doublure" };

// « 🎬 Envoyer en casting » depuis une fiche (page du profil, aperçu 👁️ de n'importe quelle liste) : choisir le projet
// puis le rôle déjà créé. Les projets ne sont chargés qu'à l'ouverture.
export function EnvoyerEnCasting({
  figurantId,
  nom,
  taille,
  superposee = false,
}: {
  figurantId: string;
  nom: string;
  taille?: "petit";
  superposee?: boolean;
}) {
  const [ouverte, setOuverte] = useState(false);
  const [projets, setProjets] = useState<{ id: string; nom: string }[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [envois, setEnvois] = useState<Envoi[]>([]);

  // Trace « Envoyé·e dans … » : relue à l'affichage de la fiche et après chaque envoi.
  const relireEnvois = useCallback(() => {
    castingsDuProfil(figurantId).then((r) => setEnvois(r.envois)).catch(() => {});
  }, [figurantId]);
  useEffect(() => {
    relireEnvois();
  }, [relireEnvois]);

  function ouvrir() {
    setOuverte(true);
    setErreur(null);
    if (projets) return;
    startTransition(async () => {
      const res = await projetsPourEnvoi();
      if (res.error || !res.projets) return setErreur(res.error ?? "Impossible de charger les projets.");
      setProjets(res.projets);
    });
  }

  return (
    <>
      <Button type="button" variant="secondary" taille={taille} onClick={ouvrir}>
        🎬 Envoyer en casting
      </Button>
      {envois.length > 0 && (
        <ul className="flex flex-wrap gap-1.5 text-xs font-medium" aria-label="Déjà envoyé·e en casting">
          {envois.map((e, i) => (
            <li key={i} className="rounded-full border border-border-strong px-2 py-0.5">
              🎬 Envoyé·e dans {e.projet}
              {e.role ? ` · ${e.role}` : ""}
              {e.categorie && CATEGORIE[e.categorie] ? ` (${CATEGORIE[e.categorie]})` : ""}
            </li>
          ))}
        </ul>
      )}
      {ouverte && (
        <Modale titre="🎬 Envoyer en casting" sousTitre={nom} onClose={() => setOuverte(false)} superposee={superposee}>
          {pending && !projets && <p className="text-sm text-text-muted">Chargement des projets…</p>}
          {erreur && (
            <p role="alert" className="text-sm font-medium text-danger">
              {erreur}
            </p>
          )}
          {projets && projets.length === 0 && <p className="text-sm">Aucun projet en cours.</p>}
          {projets && projets.length > 0 && <AddToCastingBar
              figurantIds={[figurantId]}
              projets={projets}
              onDone={() => {
                setOuverte(false);
                relireEnvois();
              }}
            />}
        </Modale>
      )}
    </>
  );
}
