"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { lancerEnvolVers } from "@/components/ui/effets";
import { deplacerOuAjouterCastingEntries, listCastingRolesForProjet } from "@/lib/casting/actions";

type Action = "deplacer" | "ajouter";

// Contenu de la fenêtre « ↪ Déplacer / Ajouter » de la barre de sélection du casting : déplacer les profils choisis vers un
// autre rôle du projet, ou les ajouter en plus dans un ou plusieurs autres rôles.
export function AutresRolesSelection({
  projetId,
  roleActuelId,
  entryIds,
  onTermine,
}: {
  projetId: string;
  roleActuelId: string;
  entryIds: string[];
  onTermine: () => void;
}) {
  const router = useRouter();
  const [action, setAction] = useState<Action>("deplacer");
  const [roles, setRoles] = useState<{ id: string; nom: string }[] | null>(null);
  const [choisis, setChoisis] = useState<string[]>([]);
  // Recherche dans la liste des rôles (11/12/2026 : 80 rôles dans un projet). Les rôles déjà cochés restent affichés.
  const [recherche, setRecherche] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [bilan, setBilan] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const n = entryIds.length;

  useEffect(() => {
    let annule = false;
    listCastingRolesForProjet(projetId).then((res) => {
      if (annule) return;
      if (res.error) setErreur(res.error);
      else setRoles((res.roles ?? []).filter((r) => r.id !== roleActuelId));
    });
    return () => {
      annule = true;
    };
  }, [projetId, roleActuelId]);

  function changerAction(a: Action) {
    setAction(a);
    // Déplacer : un seul rôle. On garde le premier choisi.
    if (a === "deplacer") setChoisis((c) => c.slice(0, 1));
  }

  function basculer(id: string) {
    setChoisis((c) => (action === "deplacer" ? [id] : c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  }

  function valider() {
    if (choisis.length === 0) return;
    setErreur(null);
    setBilan(null);
    startTransition(async () => {
      const res = await deplacerOuAjouterCastingEntries(entryIds, choisis, action);
      if (res.error) {
        setErreur(res.error);
        return;
      }
      const ok = res.ok ?? 0;
      const morceaux = [
        `${ok} profil${ok > 1 ? "s" : ""} ${action === "deplacer" ? "déplacé" : "ajouté"}${ok > 1 ? "s" : ""}`,
        res.deja ? `${res.deja} déjà dans le rôle` : null,
        res.echecs ? `${res.echecs} en échec` : null,
      ].filter(Boolean);
      // Les photos s'envolent vers la carte du rôle d'arrivée (le premier, s'il y en a plusieurs).
      lancerEnvolVers(
        [`#role-carte-${choisis[0]}`, `#role-ouvert-${choisis[0]}`, 'nav[aria-label="Sections"] a[href^="/casting"]'],
        entryIds,
        ok
      );
      router.refresh();
      if (!res.deja && !res.echecs) {
        onTermine();
        return;
      }
      setBilan(morceaux.join(" · ") + ".");
    });
  }

  const simplifier = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const q = simplifier(recherche.trim());
  const rolesVisibles = (roles ?? []).filter((r) => !q || choisis.includes(r.id) || simplifier(r.nom).includes(q));

  const nomsChoisis = (roles ?? []).filter((r) => choisis.includes(r.id)).map((r) => `« ${r.nom} »`);

  return (
    <div className="flex flex-col gap-4">
      <div role="radiogroup" aria-label="Que faire des profils sélectionnés" className="grid gap-2 sm:grid-cols-2">
        {(
          [
            ["deplacer", "↪ Déplacer", "Ils quittent ce rôle. Statut, notes, photos, vidéos et avis du réal les suivent."],
            ["ajouter", "＋ Ajouter aussi", "Ils restent dans ce rôle et entrent en plus dans les rôles choisis, au statut de départ."],
          ] as const
        ).map(([valeur, titre, aide]) => (
          <button
            key={valeur}
            type="button"
            role="radio"
            aria-checked={action === valeur}
            onClick={() => changerAction(valeur)}
            disabled={pending}
            className={cn(
              "flex flex-col gap-0.5 rounded-xl border px-3 py-2 text-left",
              action === valeur ? "border-coral bg-coral/10" : "border-border hover:border-border-strong"
            )}
          >
            <span className="text-sm font-semibold">{titre}</span>
            <span className="text-xs text-text-muted">{aide}</span>
          </button>
        ))}
      </div>

      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1 text-sm font-medium">{action === "deplacer" ? "Vers le rôle" : "Dans les rôles"}</legend>
        {roles === null && !erreur && <p className="text-sm text-text-muted">Chargement des rôles…</p>}
        {roles && roles.length === 0 && <p className="text-sm text-text-muted">Il n&apos;y a pas d&apos;autre rôle sur ce projet.</p>}
        {roles && roles.length > 10 && (
          <input
            type="search"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            placeholder="🔍 Chercher un rôle…"
            aria-label="Chercher un rôle"
            className="rounded-lg border-2 border-border-strong bg-ink px-3 py-1.5 text-sm outline-none focus:border-text"
          />
        )}
        {roles && roles.length > 0 && q && rolesVisibles.length === 0 && (
          <p className="text-sm text-text-muted">Aucun rôle ne correspond.</p>
        )}
        {roles && rolesVisibles.length > 0 && (
          <div className="flex max-h-64 flex-col gap-1 overflow-y-auto rounded-lg border border-border bg-ink p-2">
            {rolesVisibles.map((r) => (
              <label key={r.id} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-sm hover:bg-coral/10">
                <input
                  type={action === "deplacer" ? "radio" : "checkbox"}
                  name="role-cible"
                  checked={choisis.includes(r.id)}
                  onChange={() => basculer(r.id)}
                  disabled={pending}
                  className="accent-coral"
                />
                {r.nom}
              </label>
            ))}
          </div>
        )}
      </fieldset>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" disabled={pending || choisis.length === 0} onClick={valider}>
          {pending
            ? "En cours…"
            : choisis.length === 0
              ? "Choisis un rôle"
              : `${action === "deplacer" ? "Déplacer" : "Ajouter"} ${n} profil${n > 1 ? "s" : ""} ${action === "deplacer" ? "vers" : "dans"} ${nomsChoisis.join(", ")}`}
        </Button>
        {erreur && <span className="text-sm text-danger">{erreur}</span>}
        {bilan && (
          <span role="status" className="text-sm text-text-muted">
            {bilan}
          </span>
        )}
      </div>
    </div>
  );
}
