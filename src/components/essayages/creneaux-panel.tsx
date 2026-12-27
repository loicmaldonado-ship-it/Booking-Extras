"use client";

import { useConfirmation } from "@/components/ui/confirmation";
import { Fragment, useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Card, Badge } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import type { Genre } from "@/lib/figurants/types";
import { indexDeLaPause, PAUSE_PAR_DEFAUT, type Pause } from "@/lib/casting-presentiel/pause";

type CreneauActionState = { error?: string; success?: boolean; count?: number } | undefined;
type CreneauAction = (prevState: CreneauActionState, formData: FormData) => Promise<CreneauActionState>;

export type Creneau = {
  id: string;
  heure_debut: string;
  heure_fin: string;
  capacite: number;
};

export type CreneauAssignment = { creneau_id: string | null; genre: Genre | null };

function heureLabel(h: string) {
  return h.slice(0, 5);
}

export function CreneauxPanel({
  creneaux,
  assignments,
  generateCreneaux,
  addCreneau,
  removeCreneau,
  pause,
  enregistrerPause,
}: {
  creneaux: Creneau[];
  assignments: CreneauAssignment[];
  generateCreneaux: CreneauAction;
  addCreneau: CreneauAction;
  removeCreneau: (creneauId: string) => Promise<{ error?: string }>;
  // Casting présentiel seulement : pause déjeuner de la journée (affichée parmi les créneaux et sur le planning).
  pause?: Pause | null;
  enregistrerPause?: CreneauAction;
}) {
  const router = useRouter();
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [removePending, startRemove] = useTransition();
  const { confirmer, fenetre } = useConfirmation();
  const [mode, setMode] = useState<"none" | "generate" | "manual">("none");

  const [genState, genAction, genPending] = useActionState(generateCreneaux, undefined);
  const genFormRef = useRef<HTMLFormElement>(null);

  const [addState, addAction, addPending] = useActionState(addCreneau, undefined);
  const addFormRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (genState?.success) genFormRef.current?.reset();
  }, [genState]);

  useEffect(() => {
    if (addState?.success) addFormRef.current?.reset();
  }, [addState]);

  function countsFor(creneauId: string) {
    const list = assignments.filter((a) => a.creneau_id === creneauId);
    return {
      total: list.length,
      femmes: list.filter((a) => a.genre === "Femme").length,
      hommes: list.filter((a) => a.genre === "Homme").length,
      nb: list.filter((a) => a.genre === "Non-binaire").length,
    };
  }

  const tries = [...creneaux].sort((a, b) => a.heure_debut.localeCompare(b.heure_debut));
  const ouPause = pause ? indexDeLaPause(tries, pause) : -1;

  function carteCreneau(c: Creneau) {
    const counts = countsFor(c.id);
    const complet = counts.total >= c.capacite;
    return (
      <div

        id={`efface-${c.id}`}
        className="flex items-center gap-2 rounded-full border border-border bg-ink px-4 py-2 text-sm"
      >
        <span className="font-medium">
          {heureLabel(c.heure_debut)}–{heureLabel(c.heure_fin)}
        </span>
        <Badge tone={complet ? "turquoise" : "yellow"}>
          {counts.total}/{c.capacite}
        </Badge>
        <span className="text-xs text-text-muted">
          {counts.femmes}F · {counts.hommes}H · {counts.nb}NB
        </span>
        <Button variant="ghost" taille="icone" type="button" disabled={removePending} onClick={async () => { if (await confirmer({ titre: `Supprimer le créneau ${heureLabel(c.heure_debut)}–${heureLabel(c.heure_fin)} ?`, efface: `efface-${c.id}` })) startRemove(async () => {
          const result = await removeCreneau(c.id);
          setRemoveError(result.error ?? null);
          router.refresh();
        }); }} title="Supprimer ce créneau">×</Button>
      </div>
    );
  }

  return (
    <Card className="flex flex-col gap-3">
      {fenetre}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-text-muted">Créneaux horaires</h2>
        {mode === "none" && (
          <div className="flex gap-2">
            <Button type="button" variant="secondary" onClick={() => setMode("generate")}>
              Générer les créneaux de la journée
            </Button>
            <Button type="button" variant="ghost" onClick={() => setMode("manual")}>
              + Ajouter un créneau
            </Button>
          </div>
        )}
      </div>

      {removeError && <p role="alert" className="text-sm text-danger">{removeError}</p>}
      {enregistrerPause && <PauseDejeuner pause={pause ?? null} enregistrer={enregistrerPause} />}
      {creneaux.length > 0 ? (
        <div className="flex flex-wrap gap-3">
          {tries.map((c, i) => (
            <Fragment key={c.id}>
              {i === ouPause && <PastillePause pause={pause!} />}
              {carteCreneau(c)}
            </Fragment>
          ))}
          {ouPause === tries.length && <PastillePause pause={pause!} />}
        </div>
      ) : (
        mode === "none" && <p className="text-sm text-text-muted">Aucun créneau pour cette journée.</p>
      )}

      {mode === "generate" && (
        <form ref={genFormRef} action={genAction} className="flex flex-wrap items-end gap-3 border-t border-border pt-3">
          <label className="flex flex-col gap-1">
            <span className="text-xs text-text-muted">Début de journée</span>
            <input
              name="heure_debut"
              type="time"
              defaultValue="09:00"
              required
              disabled={genPending}
              className="w-28 rounded-lg border border-border bg-ink px-3 py-2 text-sm outline-none focus:border-coral disabled:opacity-60"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-text-muted">Fin de journée</span>
            <input
              name="heure_fin"
              type="time"
              defaultValue="17:00"
              required
              disabled={genPending}
              className="w-28 rounded-lg border border-border bg-ink px-3 py-2 text-sm outline-none focus:border-coral disabled:opacity-60"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-text-muted">Durée par créneau (min)</span>
            <input
              name="duree_minutes"
              type="number"
              min={5}
              step={5}
              defaultValue={60}
              required
              disabled={genPending}
              className="w-24 rounded-lg border border-border bg-ink px-3 py-2 text-sm outline-none focus:border-coral disabled:opacity-60"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-text-muted">Personnes par créneau</span>
            <input
              name="capacite"
              type="number"
              min={1}
              defaultValue={3}
              required
              disabled={genPending}
              className="w-24 rounded-lg border border-border bg-ink px-3 py-2 text-sm outline-none focus:border-coral disabled:opacity-60"
            />
          </label>
          {enregistrerPause && <ChampsPause pause={pause ?? PAUSE_PAR_DEFAUT} cocheeParDefaut={!!pause || creneaux.length === 0} disabled={genPending} />}
          <Button type="submit" disabled={genPending}>
            {genPending ? "Génération..." : "Générer"}
          </Button>
          <Button type="button" variant="ghost" onClick={() => setMode("none")}>
            Fermer
          </Button>
          {genState?.error && <p className="w-full text-sm text-danger">{genState.error}</p>}
          {genState?.success && (
            <p className="w-full text-sm text-turquoise">{genState.count} créneau(x) créé(s).</p>
          )}
        </form>
      )}

      {mode === "manual" && (
        <form ref={addFormRef} action={addAction} className="flex flex-wrap items-end gap-3 border-t border-border pt-3">
          <label className="flex flex-col gap-1">
            <span className="text-xs text-text-muted">Début</span>
            <input
              name="heure_debut"
              type="time"
              required
              disabled={addPending}
              className="w-28 rounded-lg border border-border bg-ink px-3 py-2 text-sm outline-none focus:border-coral disabled:opacity-60"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-text-muted">Fin</span>
            <input
              name="heure_fin"
              type="time"
              required
              disabled={addPending}
              className="w-28 rounded-lg border border-border bg-ink px-3 py-2 text-sm outline-none focus:border-coral disabled:opacity-60"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-text-muted">Capacité</span>
            <input
              name="capacite"
              type="number"
              min={1}
              defaultValue={3}
              required
              disabled={addPending}
              className="w-20 rounded-lg border border-border bg-ink px-3 py-2 text-sm outline-none focus:border-coral disabled:opacity-60"
            />
          </label>
          <Button type="submit" disabled={addPending}>
            {addPending ? "Ajout..." : "Ajouter"}
          </Button>
          <Button type="button" variant="ghost" onClick={() => setMode("none")}>
            Fermer
          </Button>
          {addState?.error && <p className="w-full text-sm text-danger">{addState.error}</p>}
        </form>
      )}
    </Card>
  );
}

const CLASSE_HEURE =
  "w-28 rounded-lg border border-border bg-ink px-3 py-2 text-sm outline-none focus:border-coral disabled:opacity-60";

// Case « Pause déjeuner » + heures, dans le formulaire de génération et dans le réglage de la pause.
function ChampsPause({ pause, cocheeParDefaut, disabled }: { pause: Pause; cocheeParDefaut: boolean; disabled?: boolean }) {
  return (
    <fieldset className="flex flex-wrap items-end gap-3 rounded-lg border border-border-strong px-3 py-2">
      <label className="flex items-center gap-2 self-center text-sm font-semibold">
        <input type="checkbox" name="avec_pause" defaultChecked={cocheeParDefaut} disabled={disabled} className="h-4 w-4" />
        🍽 Pause déjeuner
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-xs text-text-muted">de</span>
        <input name="pause_debut" type="time" defaultValue={pause.debut} disabled={disabled} className={CLASSE_HEURE} />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-xs text-text-muted">à</span>
        <input name="pause_fin" type="time" defaultValue={pause.fin} disabled={disabled} className={CLASSE_HEURE} />
      </label>
    </fieldset>
  );
}

function PastillePause({ pause }: { pause: Pause }) {
  return (
    <div className="flex items-center gap-2 rounded-full border-2 border-dashed border-border-strong px-4 py-2 text-sm font-semibold">
      🍽 Pause déjeuner {pause.debut}–{pause.fin}
    </div>
  );
}

// Ligne « Pause déjeuner » : montre la pause réglée, ou permet d'en mettre une, sans toucher aux créneaux.
function PauseDejeuner({ pause, enregistrer }: { pause: Pause | null; enregistrer: CreneauAction }) {
  const [ouvert, setOuvert] = useState(false);
  const router = useRouter();
  const [etat, action, pending] = useActionState<CreneauActionState, FormData>(async (avant, fd) => {
    const r = await enregistrer(avant, fd);
    if (r?.success) {
      setOuvert(false);
      router.refresh();
    }
    return r;
  }, undefined);
  const { confirmer, fenetre } = useConfirmation();
  const [retirePending, startRetire] = useTransition();
  const [retireErreur, setRetireErreur] = useState<string | null>(null);

  if (ouvert) {
    return (
      <form action={action} className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="avec_pause" value="on" />
        <span className="self-center text-sm font-semibold">🍽 Pause déjeuner</span>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-text-muted">de</span>
          <input name="pause_debut" type="time" required defaultValue={(pause ?? PAUSE_PAR_DEFAUT).debut} disabled={pending} className={CLASSE_HEURE} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-text-muted">à</span>
          <input name="pause_fin" type="time" required defaultValue={(pause ?? PAUSE_PAR_DEFAUT).fin} disabled={pending} className={CLASSE_HEURE} />
        </label>
        <Button type="submit" disabled={pending}>{pending ? "Enregistrement..." : "Enregistrer la pause"}</Button>
        <Button type="button" variant="ghost" onClick={() => setOuvert(false)}>Fermer</Button>
        {etat?.error && <p role="alert" className="w-full text-sm text-danger">{etat.error}</p>}
      </form>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      {fenetre}
      {pause ? (
        <>
          <span className="font-semibold">🍽 Pause déjeuner : {pause.debut}–{pause.fin}</span>
          <Button type="button" variant="secondary" taille="petit" onClick={() => setOuvert(true)}>Modifier</Button>
          <Button
            type="button"
            variant="ghost"
            taille="petit"
            disabled={retirePending}
            onClick={async () => {
              if (!(await confirmer({ titre: "Retirer la pause déjeuner de cette journée ?" }))) return;
              startRetire(async () => {
                const r = await enregistrer(undefined, new FormData());
                setRetireErreur(r?.error ?? null);
                router.refresh();
              });
            }}
          >
            Retirer la pause
          </Button>
        </>
      ) : (
        <>
          <span className="text-text-muted">Pas de pause déjeuner sur cette journée.</span>
          <Button type="button" variant="secondary" taille="petit" onClick={() => setOuvert(true)}>＋ Ajouter la pause déjeuner</Button>
        </>
      )}
      {retireErreur && <p role="alert" className="w-full text-sm text-danger">{retireErreur}</p>}
    </div>
  );
}
