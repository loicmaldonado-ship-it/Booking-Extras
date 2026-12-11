"use client";

import { useEffect, useState } from "react";
import { Input } from "@/components/ui/field";
import {
  CHAMPS_APTITUDES,
  NOMBRE_MAX_APTITUDES,
  normaliserAptitudes,
  suggestionsPour,
  type ChampAptitude,
  type CleAptitude,
} from "@/lib/figurants/aptitudes";
import { vocabulaireAptitudesCourant } from "@/lib/figurants/aptitudes-vocabulaire";

// Langues, sports, aptitudes : une liste d'étiquettes par champ (× pour retirer), une case pour en taper une autre,
// et des suggestions en un clic. Envoyé au serveur sous forme d'un champ caché par valeur (voir lireAptitudes).
export function AptitudesChamps({
  initial,
  tutoiement = true,
}: {
  initial: Partial<Record<CleAptitude, string[] | null>>;
  // true : textes adressés à la personne (son espace, sa candidature) ; false : fiche remplie par l'équipe.
  tutoiement?: boolean;
}) {
  // Valeurs déjà courantes dans la Base Profils (« Fitness », « Padel »…), chargées après l'affichage : elles
  // s'ajoutent aux suggestions et servent à corriger les fautes de frappe. En cas d'échec, les suggestions suffisent.
  const [courantes, setCourantes] = useState<Partial<Record<CleAptitude, string[]>>>({});
  useEffect(() => {
    let annule = false;
    vocabulaireAptitudesCourant()
      .then((v) => {
        if (!annule) setCourantes(v);
      })
      .catch(() => {});
    return () => {
      annule = true;
    };
  }, []);
  return (
    <div className="flex flex-col gap-4">
      <input type="hidden" name="aptitudes_presentes" value="1" />
      {CHAMPS_APTITUDES.map((champ) => (
        <ListeAptitude
          key={champ.cle}
          champ={champ}
          vocabulaire={[...champ.suggestions, ...(courantes[champ.cle] ?? [])]}
          initial={initial[champ.cle] ?? []}
          tutoiement={tutoiement}
        />
      ))}
    </div>
  );
}

function ListeAptitude({
  champ,
  vocabulaire,
  initial,
  tutoiement,
}: {
  champ: ChampAptitude;
  vocabulaire: string[];
  initial: string[];
  tutoiement: boolean;
}) {
  const [valeurs, setValeurs] = useState<string[]>(initial);
  const [saisie, setSaisie] = useState("");
  // « fitnesss » ajouté comme « Fitness » : on le dit, pour que la correction ne passe pas inaperçue.
  const [correction, setCorrection] = useState<{ tape: string; retenu: string } | null>(null);
  const plein = valeurs.length >= NOMBRE_MAX_APTITUDES;

  function ajouter(texte: string) {
    const tape = texte.replace(/\s+/g, " ").trim();
    const [retenu] = normaliserAptitudes([tape], vocabulaire);
    setValeurs((v) => normaliserAptitudes([...v, tape], vocabulaire));
    // Seulement pour une vraie faute : « anglais » devenu « Anglais » ne mérite pas de message.
    setCorrection(retenu && sansAccent(retenu) !== sansAccent(tape) ? { tape, retenu } : null);
    setSaisie("");
  }

  const suggestions = plein ? [] : suggestionsPour(champ, saisie, valeurs, vocabulaire);
  const idSaisie = `aptitude-${champ.cle}`;

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={idSaisie} className="text-sm font-medium">
        {champ.label}
      </label>
      {tutoiement && <p className="-mt-1 text-xs text-text-muted">{champ.aide}</p>}

      {valeurs.map((v) => (
        <input key={v} type="hidden" name={champ.cle} value={v} />
      ))}

      {valeurs.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label={`${champ.label} choisies`}>
          {valeurs.map((v) => (
            <li key={v}>
              <button
                type="button"
                onClick={() => setValeurs((liste) => liste.filter((x) => x !== v))}
                className="flex items-center gap-1.5 rounded-full border-2 border-border-strong bg-ink-raised px-3 py-1 text-sm font-medium"
                aria-label={`Retirer ${v}`}
                title={`Retirer ${v}`}
              >
                {v}
                <span aria-hidden className="text-text-muted">
                  ×
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {!plein && (
        <div className="flex gap-2">
          <Input
            id={idSaisie}
            value={saisie}
            onChange={(e) => setSaisie(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                // Entrée ajoute la valeur au lieu d'envoyer tout le formulaire.
                e.preventDefault();
                if (saisie.trim()) ajouter(saisie);
              }
            }}
            placeholder={champ.exemple}
            maxLength={60}
            className="min-w-0 flex-1"
          />
          <button
            type="button"
            onClick={() => ajouter(saisie)}
            disabled={!saisie.trim()}
            className="shrink-0 rounded-xl border-2 border-border-strong px-3 text-sm font-semibold disabled:opacity-50"
          >
            Ajouter
          </button>
        </div>
      )}

      {correction && (
        <p className="text-xs text-text-muted" role="status">
          « {correction.tape} » ajouté comme <strong className="text-text">{correction.retenu}</strong>.
        </p>
      )}

      {suggestions.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-text-muted">Suggestions :</span>
          {suggestions.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => ajouter(s)}
              className="rounded-full border border-border-strong px-2.5 py-0.5 text-xs font-medium hover:border-coral/60"
            >
              + {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const sansAccent = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

// Affichage en lecture (fiche, candidature) : une ligne par champ rempli.
export function AptitudesLecture({ figurant }: { figurant: Partial<Record<CleAptitude, string[] | null>> }) {
  const lignes = CHAMPS_APTITUDES.filter((c) => (figurant[c.cle] ?? []).length > 0);
  if (lignes.length === 0) return null;
  return (
    <dl className="flex flex-col gap-1.5 text-sm">
      {lignes.map((c) => (
        <div key={c.cle} className="flex flex-wrap items-baseline gap-x-2">
          <dt className="text-text-muted">{c.label} :</dt>
          <dd>{(figurant[c.cle] ?? []).join(", ")}</dd>
        </div>
      ))}
    </dl>
  );
}
