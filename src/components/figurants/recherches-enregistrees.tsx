"use client";

import { useState, useTransition } from "react";
import Link from "@/components/ui/lien";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { useConfirmation } from "@/components/ui/confirmation";
import { cn } from "@/lib/cn";
import { enregistrerRecherche, supprimerRecherche } from "@/lib/figurants/recherches-actions";
import { NOM_RECHERCHE_MAX, memeRecherche } from "@/lib/figurants/recherches-regles";
import type { RechercheEnregistree } from "@/lib/figurants/recherches";

// Recherches enregistrées (29/12/2026) : sous le panneau de recherche de la Base Profils, les combinaisons de critères
// gardées par ce compte — un clic relance la recherche. Celle qui est à l'écran est marquée « ✓ » et en couleur pleine.
export function RecherchesEnregistrees({
  recherches,
  requeteCourante,
  vue,
}: {
  recherches: RechercheEnregistree[];
  // Les critères de la page (sans la vue ni la page), ou null s'il n'y en a aucun à garder.
  requeteCourante: string | null;
  vue: string | null;
}) {
  const { confirmer, fenetre } = useConfirmation();
  const [saisie, setSaisie] = useState(false);
  const [nom, setNom] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  const dejaGardee = requeteCourante !== null && recherches.some((r) => memeRecherche(r.requete, requeteCourante));

  if (recherches.length === 0 && requeteCourante === null) return null;

  function garder() {
    if (!requeteCourante || enCours) return;
    setErreur(null);
    demarrer(async () => {
      const res = await enregistrerRecherche(nom, requeteCourante);
      if (res.error) setErreur(res.error);
      else {
        setSaisie(false);
        setNom("");
      }
    });
  }

  async function supprimer(r: RechercheEnregistree) {
    if (!(await confirmer({ titre: `Supprimer la recherche « ${r.nom} » ?`, detail: "Seule la recherche gardée est supprimée : aucun profil n'est touché.", bouton: "Oui, supprimer", efface: `recherche-${r.id}` }))) return;
    setErreur(null);
    demarrer(async () => {
      const res = await supprimerRecherche(r.id);
      if (res.error) setErreur(res.error);
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {recherches.length > 0 && <span className="text-sm font-semibold text-text">⭐ Mes recherches :</span>}
        {recherches.map((r) => {
          const active = requeteCourante !== null && memeRecherche(r.requete, requeteCourante);
          return (
            <span
              key={r.id}
              id={`recherche-${r.id}`}
              className={cn("flex items-stretch overflow-hidden rounded-full border-2", active ? "border-coral bg-coral text-ink" : "border-border-strong bg-ink text-text")}
            >
              <Link
                href={`/figurants?${r.requete}${vue ? `&vue=${vue}` : ""}`}
                aria-current={active ? "true" : undefined}
                className="px-3 py-1.5 text-sm font-semibold hover:underline"
              >
                {active ? "✓ " : ""}
                {r.nom}
              </Link>
              <button
                type="button"
                onClick={() => void supprimer(r)}
                disabled={enCours}
                aria-label={`Supprimer la recherche ${r.nom}`}
                title="Supprimer cette recherche gardée"
                className="border-l-2 border-inherit px-2.5 text-sm font-bold hover:bg-text hover:text-ink"
              >
                ×
              </button>
            </span>
          );
        })}
        {requeteCourante !== null && !dejaGardee && !saisie && (
          <Button type="button" variant="ghost" onClick={() => { setErreur(null); setSaisie(true); }}>
            ⭐ Garder cette recherche
          </Button>
        )}
      </div>
      {saisie && requeteCourante !== null && !dejaGardee && (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            garder();
          }}
        >
          <label className="flex w-full flex-col gap-1 text-sm font-semibold text-text sm:w-72">
            Nom de la recherche
            <Input autoFocus value={nom} maxLength={NOM_RECHERCHE_MAX} onChange={(e) => setNom(e.target.value)} placeholder="Ex. Hommes 40-60 Paris" />
          </label>
          <Button type="submit" disabled={enCours || !nom.trim()}>
            {enCours ? "…" : "⭐ Garder"}
          </Button>
          <Button type="button" variant="ghost" onClick={() => setSaisie(false)}>
            Annuler
          </Button>
        </form>
      )}
      {erreur && (
        <p role="alert" className="text-sm font-semibold text-text">
          ⚠️ {erreur}
        </p>
      )}
      {fenetre}
    </div>
  );
}
