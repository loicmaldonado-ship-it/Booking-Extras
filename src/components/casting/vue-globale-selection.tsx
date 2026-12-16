"use client";

// Sélection rapide dans la vue globale du Casting (16/12/2026, demande de Loïc : « une petite case avant la photo,
// pour changer rapidement les statuts, avec les mêmes options que quand on est en principale »).
// Une sélection à la fois, dans un seul rôle (comme sur la page Casting, où chaque rôle a sa barre) : cocher dans un
// autre rôle repart de zéro. La barre est celle de la page Casting (ActionsSelectionRole) ; ce qu'il lui faut pour
// le rôle est lu à la première case cochée.
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { ActionsSelectionRole } from "@/components/casting/actions-selection-role";
import { chargerActionsRole, type DonneesActionsRole } from "@/lib/casting/selection-vue-globale";

type Selection = { roleId: string | null; ids: Set<string>; generation: number };
type ContexteSelection = {
  selection: Selection;
  estCoche: (roleId: string, entryId: string) => boolean;
  // Coche ces personnes (ou les décoche si elles le sont toutes déjà).
  basculer: (roleId: string, entryIds: string[]) => void;
};
const Contexte = createContext<ContexteSelection | null>(null);

export function useSelectionVueGlobale() {
  return useContext(Contexte);
}

export function SelectionVueGlobale({ children }: { children: ReactNode }) {
  const [selection, setSelection] = useState<Selection>({ roleId: null, ids: new Set(), generation: 0 });

  const valeur: ContexteSelection = {
    selection,
    estCoche: (roleId, entryId) => selection.roleId === roleId && selection.ids.has(entryId),
    basculer: (roleId, entryIds) =>
      setSelection((s) => {
        const memeRole = s.roleId === roleId && s.ids.size > 0;
        const ids = new Set(memeRole ? s.ids : []);
        const toutes = entryIds.every((id) => ids.has(id));
        for (const id of entryIds) {
          if (toutes) ids.delete(id);
          else ids.add(id);
        }
        // Nouvelle sélection (autre rôle, ou on repart de rien) : les données du rôle sont relues, à jour.
        return { roleId, ids, generation: memeRole ? s.generation : s.generation + 1 };
      }),
  };

  return (
    <Contexte.Provider value={valeur}>
      {children}
      <BarreSelection selection={selection} vider={(ids) => setSelection((s) => ({ ...s, ids }))} />
    </Contexte.Provider>
  );
}

function BarreSelection({ selection, vider }: { selection: Selection; vider: (ids: Set<string>) => void }) {
  const [charge, setCharge] = useState<{ cle: string; donnees: DonneesActionsRole } | null>(null);
  const [erreur, setErreur] = useState<{ cle: string; texte: string } | null>(null);
  const cle = `${selection.roleId}:${selection.generation}`;
  const actif = !!selection.roleId && selection.ids.size > 0;

  useEffect(() => {
    if (!selection.roleId || selection.ids.size === 0) return;
    if (charge?.cle === cle) return;
    let enCours = true;
    chargerActionsRole(selection.roleId)
      .then((r) => {
        if (!enCours) return;
        if (r.error || !r.donnees) setErreur({ cle, texte: r.error ?? "Impossible de préparer les actions." });
        else setCharge({ cle, donnees: r.donnees });
      })
      .catch(() => enCours && setErreur({ cle, texte: "Impossible de préparer les actions : vérifie la connexion." }));
    return () => {
      enCours = false;
    };
  }, [cle, selection.roleId, selection.ids.size, charge?.cle]);

  const places = useMemo(() => new Map(charge?.donnees.presentielAssignments ?? []), [charge]);

  if (!actif) return null;
  if (!charge || charge.cle !== cle) {
    const texte = erreur?.cle === cle ? erreur.texte : "Préparation des actions…";
    return (
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-3">
        <div className="pointer-events-auto flex flex-wrap items-center gap-3 rounded-2xl border-2 border-border-strong bg-ink px-4 py-2 text-sm shadow-lg">
          <strong>
            {selection.ids.size} sélectionné{selection.ids.size > 1 ? "·es" : "·e"}
          </strong>
          <span role={erreur?.cle === cle ? "alert" : "status"}>{texte}</span>
          <button
            type="button"
            onClick={() => vider(new Set())}
            className="rounded-full border border-border-strong px-3 py-1 font-semibold hover:border-text"
          >
            Annuler
          </button>
        </div>
      </div>
    );
  }
  const d = charge.donnees;
  return (
    <ActionsSelectionRole
      projetId={d.projetId}
      projetNom={d.projetNom}
      origin={d.origin}
      signature={d.signature}
      role={d.role}
      entries={d.entries}
      selected={selection.ids}
      setSelected={vider}
      templates={d.templates}
      presentielJournees={d.presentielJournees}
      presentielAssignments={places}
    />
  );
}

// Case à cocher d'une ligne (avant la photo).
export function CaseSelection({ roleId, entryId, nom }: { roleId: string; entryId: string; nom: string }) {
  const ctx = useSelectionVueGlobale();
  if (!ctx) return null;
  return (
    <input
      type="checkbox"
      checked={ctx.estCoche(roleId, entryId)}
      onChange={() => ctx.basculer(roleId, [entryId])}
      aria-label={`Sélectionner ${nom}`}
      className="h-5 w-5 shrink-0 cursor-pointer accent-coral"
    />
  );
}

// « Cocher les N » / « Décocher les N » : pour un rôle entier ou une partie.
export function CocherTout({ roleId, entryIds, libelle }: { roleId: string; entryIds: string[]; libelle: string }) {
  const ctx = useSelectionVueGlobale();
  if (!ctx || entryIds.length === 0) return null;
  const toutes = entryIds.every((id) => ctx.estCoche(roleId, id));
  return (
    <button
      type="button"
      onClick={() => ctx.basculer(roleId, entryIds)}
      aria-pressed={toutes}
      className="rounded-full border border-border-strong px-2.5 py-0.5 text-xs font-semibold hover:border-text"
    >
      {toutes ? `☑ Décocher ${libelle}` : `☐ Cocher ${libelle}`} ({entryIds.length})
    </button>
  );
}
