"use client";

import { useActionState, useRef, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import type { Annonce } from "@/lib/annonces/types";
import { CACHETS } from "@/lib/candidatures/types";
import { AfficheEditor } from "./affiche-editor";
import { LibelleEnvoi } from "@/components/ui/libelle-envoi";

type Action = (
  prevState: unknown,
  formData: FormData
) => Promise<{ error?: string } | void>;

export function AnnonceForm({
  action,
  annonce,
  projets,
  defaultProjetId,
  retour,
}: {
  action: Action;
  annonce?: Annonce;
  projets: { id: string; nom: string }[];
  defaultProjetId?: string;
  // Page où revenir après l'enregistrement (ex. les candidatures de l'annonce quand on modifie depuis là).
  retour?: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const formRef = useRef<HTMLFormElement>(null);
  // Types cochés : le ciblage par lieu ne concerne que les annonces figurant·es / silhouettes.
  const [types, setTypes] = useState<string[]>(annonce?.types_cachet ?? []);
  const [cibler, setCibler] = useState(annonce?.ciblage_lieu ?? false);
  const ciblable = types.some((t) => ["Figurant", "Silhouette", "Silhouette parlante"].includes(t));
  const styleAffiche = {
    couleur: annonce?.affiche_couleur ?? null,
    police: annonce?.affiche_police ?? null,
    couleurTitre: annonce?.affiche_couleur_titre ?? null,
    policeCorps: annonce?.affiche_police_corps ?? null,
    couleurCorps: annonce?.affiche_couleur_corps ?? null,
    tailleCorps: annonce?.affiche_taille_corps ?? null,
  };

  // En modification, l'affiche et son aperçu restent visibles à droite
  // pendant qu'on modifie le texte de l'annonce.
  return (
    <form
      ref={formRef}
      action={formAction}
      className={annonce ? "grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px]" : "flex flex-col gap-6"}
    >
      {retour && <input type="hidden" name="retour" value={retour} />}
      <div className="flex min-w-0 flex-col gap-6">
        {state?.error && (
          <div className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
            {state.error}
          </div>
        )}

        <Card className="flex flex-col gap-4">
          <h2 className="text-lg font-semibold">Annonce</h2>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Titre" required>
              <Input name="titre" defaultValue={annonce?.titre} required />
            </Field>
            <Field label="Projet" required>
              <Select
                name="projet_id"
                defaultValue={annonce?.projet_id ?? defaultProjetId ?? ""}
                required
              >
                <option value=""></option>
                {projets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nom}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Date recherchée">
              <Input type="date" name="date_recherchee" defaultValue={annonce?.date_recherchee ?? ""} />
            </Field>
            <Field label="Lieu">
              <Input name="lieu" defaultValue={annonce?.lieu ?? ""} />
            </Field>
            <Field label="Statut">
              <Select name="statut" defaultValue={annonce?.statut ?? "ouverte"}>
                <option value="ouverte">Ouverte</option>
                <option value="fermée">Fermée</option>
              </Select>
            </Field>
            <Field label="Limite de candidatures (optionnel)">
              <Input
                type="number"
                min={0}
                name="limite_candidatures"
                placeholder="Illimité"
                defaultValue={annonce?.limite_candidatures ?? ""}
              />
            </Field>
          </div>
          <div>
            <span className="mb-1.5 block text-xs font-medium text-text-muted">
              Type(s) de profil recherché — affiché sur l&apos;annonce
            </span>
            <div className="flex flex-wrap gap-3">
              {CACHETS.map((c) => (
                <label key={c} className="flex items-center gap-1.5 text-sm">
                  <input
                    type="checkbox"
                    name="types_cachet"
                    value={c}
                    defaultChecked={annonce?.types_cachet?.includes(c) ?? false}
                    onChange={(e) => setTypes((t) => (e.target.checked ? [...t, c] : t.filter((x) => x !== c)))}
                    className="h-4 w-4 rounded border-border accent-coral"
                  />
                  {c}
                </label>
              ))}
            </div>
            {ciblable && (
              <div className="mt-3 flex flex-col gap-3 rounded-xl border border-border bg-ink px-4 py-3">
                <label className="flex w-fit items-center gap-2 text-sm font-medium">
                  <input
                    type="checkbox"
                    name="ciblage_lieu"
                    checked={cibler}
                    onChange={(e) => setCibler(e.target.checked)}
                    className="h-4 w-4 rounded border-border accent-coral"
                  />
                  Cibler par lieu : alerter si un·e candidat·e habite loin du décor
                </label>
                {cibler && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_9rem]">
                    <Field label="Lieu du décor (adresse ou code postal)" required>
                      <Input name="lieu_decor" required defaultValue={annonce?.lieu_decor ?? ""} placeholder="Ex. 75001" />
                    </Field>
                    <Field label="Rayon (km)" required>
                      <Input type="number" name="lieu_decor_rayon_km" min={1} max={1000} required defaultValue={annonce?.lieu_decor_rayon_km ?? 100} />
                    </Field>
                  </div>
                )}
                <p className="text-xs text-text-muted">
                  Option : dans les candidatures, une alerte « à 130 km du décor » apparaît pour les personnes hors du rayon.
                  Rien n&apos;est refusé : les candidat·es ne voient pas ce réglage.
                </p>
              </div>
            )}
          </div>
          <Field label="Description">
            <Textarea name="description" defaultValue={annonce?.description ?? ""} />
          </Field>
          <label className="flex w-fit items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="ouverte_mineurs"
              defaultChecked={annonce?.ouverte_mineurs ?? false}
              className="h-4 w-4 rounded border-border accent-coral"
            />
            Ouverte aux moins de 16 ans
          </label>
          <label className="flex w-fit items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="bande_demo_obligatoire"
              defaultChecked={annonce?.bande_demo_obligatoire ?? false}
              className="h-4 w-4 rounded border-border accent-coral"
            />
            Lien de bande démo obligatoire pour postuler
          </label>
          <label className="flex w-fit items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="myrole_obligatoire"
              defaultChecked={annonce?.myrole_obligatoire ?? false}
              className="h-4 w-4 rounded border-border accent-coral"
            />
            Mail utilisé dans Myrole obligatoire pour postuler (sinon facultatif)
          </label>
          <label className="flex w-fit items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="demande_vehicule"
              defaultChecked={annonce?.demande_vehicule ?? false}
              className="h-4 w-4 rounded border-border accent-coral"
            />
            🚗 Demander le véhicule (type, marque, photo) : pour le covoiturage ou un véhicule à l&apos;image
          </label>
          <label className="flex w-fit items-start gap-2 text-sm">
            <input
              type="checkbox"
              name="vip"
              defaultChecked={annonce?.vip ?? false}
              className="mt-0.5 h-4 w-4 rounded border-border accent-coral"
            />
            <span>
              <strong>⭐ VIP</strong> : l&apos;annonce n&apos;apparaît pas sur le site (accueil, espace candidat·es) ; seules
              les personnes qui ont le lien peuvent postuler. Pour les proches de l&apos;équipe.
            </span>
          </label>
        </Card>

        {!annonce && <AfficheEditor formRef={formRef} initial={styleAffiche} />}

        <div className="flex gap-3">
          <Button type="submit" disabled={pending}>
            <LibelleEnvoi etat={pending ? "envoi" : "pret"} enCours="Enregistrement">{annonce ? "Enregistrer" : "Créer l'annonce"}</LibelleEnvoi>
          </Button>
        </div>
      </div>

      {annonce && (
        <div className="lg:sticky lg:top-6">
          <AfficheEditor annonceId={annonce.id} formRef={formRef} initial={styleAffiche} />
        </div>
      )}
    </form>
  );
}
