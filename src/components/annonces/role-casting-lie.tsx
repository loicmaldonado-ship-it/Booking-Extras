"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { SelectMenu } from "@/components/ui/menu-choix";
import { lierRoleCasting } from "@/lib/annonces/role-casting";

type Role = { id: string; nom: string; categorie_cachet: "role" | "silhouette" | "doublure" };
const GROUPES: [Role["categorie_cachet"], string][] = [["role", "Rôles"], ["silhouette", "Silhouettes (figu)"], ["doublure", "Doublures"]];

// « 🎬 Rôle lié au casting » : les candidat·es de l'annonce sont proposé·es directement dans ce rôle à l'envoi en casting.
export function RoleCastingLie({ annonceId, roles, roleId }: { annonceId: string; roles: Role[]; roleId: string | null }) {
  const router = useRouter();
  const [valeur, setValeur] = useState(roleId ?? "");
  const [erreur, setErreur] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <label htmlFor="role-casting-lie" className="font-semibold">
        🎬 Rôle lié au casting
      </label>
      <SelectMenu
        id="role-casting-lie"
        value={valeur}
        disabled={pending}
        onChange={(e) => {
          const v = e.target.value;
          setValeur(v);
          startTransition(async () => {
            const r = await lierRoleCasting(annonceId, v || null);
            setErreur(r.error ?? null);
            router.refresh();
          });
        }}
        className="w-56 rounded-lg border border-border-strong bg-ink px-3 py-2 text-sm"
      >
        <option value="">Aucun rôle lié</option>
        {GROUPES.map(([cat, label]) => {
          const groupe = roles.filter((r) => r.categorie_cachet === cat).sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
          return groupe.length === 0 ? null : (
            <optgroup key={cat} label={label}>
              {groupe.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.nom}
                </option>
              ))}
            </optgroup>
          );
        })}
      </SelectMenu>
      {roles.length === 0 && <span className="text-xs text-text-muted">Crée d&apos;abord un rôle dans le Casting de ce projet.</span>}
      {erreur && <span role="alert" className="text-xs font-medium text-danger">{erreur}</span>}
    </div>
  );
}
