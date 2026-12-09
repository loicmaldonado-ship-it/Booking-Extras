"use client";

import { nomComplet } from "@/lib/noms";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { messageChoixProfils, useChoixProfils } from "@/components/figurants/use-choix-profils";
import { addFigurantToCastingRole } from "@/lib/casting/actions";


// Sans accents ni majuscules : « Zoé » et « zoe » se retrouvent.
const simple = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function QuickAddFigurantCasting({
  roleId,
  alreadyAddedIds,
}: {
  roleId: string;
  alreadyAddedIds: string[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  // Profils chargés au premier clic sur « + Ajouter un profil » (voir use-choix-profils.ts).
  const choix = useChoixProfils();
  const figurants = choix.profils;

  const addedSet = useMemo(() => new Set(alreadyAddedIds), [alreadyAddedIds]);

  const results = useMemo(() => {
    if (query.trim().length < 1) return [];
    const q = simple(query.trim());
    return (figurants ?? [])
      .filter((f) => !addedSet.has(f.id))
      .filter((f) => simple(`${f.prenom} ${f.nom}`).includes(q) || simple(`${f.nom} ${f.prenom}`).includes(q))
      .slice(0, 12);
  }, [query, figurants, addedSet]);

  function add(figurantId: string) {
    setError(null);
    startTransition(async () => {
      const result = await addFigurantToCastingRole(roleId, figurantId);
      if (result?.error) {
        setError(result.error);
        return;
      }
      setQuery("");
      router.refresh();
    });
  }

  if (!open) {
    return (
      <Button type="button" variant="secondary" onClick={() => {
          setOpen(true);
          choix.charger();
        }}>
        + Ajouter un profil depuis la base
      </Button>
    );
  }

  return (
    <div className="relative">
      <div className="flex items-center gap-2">
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={choix.enAttente ? "Chargement des profils…" : "Chercher un nom..."}
          disabled={pending}
          className="w-64 rounded-full border border-border bg-ink px-4 py-2 text-sm outline-none focus:border-coral disabled:opacity-60"
        />
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            setOpen(false);
            setQuery("");
            setError(null);
            choix.oublier();
          }}
        >
          Annuler
        </Button>
      </div>

      {error && <p className="mt-1 text-xs text-danger">{error}</p>}

      {query.trim().length > 0 && (
        <div className="absolute left-0 top-full z-20 mt-1 w-64 overflow-hidden rounded-xl border border-border bg-ink-raised-2 shadow-xl">
          {!figurants ? (
            <p className="px-4 py-3 text-sm text-text-muted">{messageChoixProfils(choix.erreur)}</p>
            ) : results.length === 0 ? (
            <p className="px-4 py-3 text-sm text-text-muted">Aucun profil trouvé.</p>
          ) : (
            results.map((f) => (
              <button
                key={f.id}
                type="button"
                disabled={pending}
                onClick={() => add(f.id)}
                className="block w-full px-4 py-2 text-left text-sm hover:bg-ink-raised disabled:opacity-60"
              >
                {nomComplet(f)}
                {f.est_comedien && <span className="ml-2 text-xs text-text-muted">comédien·ne</span>}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
