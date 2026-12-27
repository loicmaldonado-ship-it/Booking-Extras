"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useConfirmation } from "@/components/ui/confirmation";
import { addAnnonceProfil, removeAnnonceProfil } from "@/lib/annonces/profils";
import { PROFILS_SUGGERES, emojiProfil, type AnnonceProfil } from "@/lib/annonces/profils-types";

// Profils recherchés : la personne coche ceux pour lesquels elle postule ; Candidatures affiche un onglet par profil.
export function ProfilsManager({ annonceId, profils }: { annonceId: string; profils: AnnonceProfil[] }) {
  const router = useRouter();
  const [nom, setNom] = useState("");
  const [aDeux, setADeux] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [retrait, startRetrait] = useTransition();
  const { confirmer, fenetre } = useConfirmation();
  const [state, formAction, pending] = useActionState(async (avant: unknown, fd: FormData) => {
    const res = await addAnnonceProfil(annonceId, avant, fd);
    if (res.success) {
      setNom("");
      setADeux(false);
    }
    return res;
  }, undefined);

  const pris = new Set(profils.map((p) => p.nom.toLowerCase()));
  const suggestions = PROFILS_SUGGERES.filter((s) => !pris.has(s.nom.toLowerCase()));

  async function retirer(p: AnnonceProfil) {
    if (
      !(await confirmer({
        titre: `Retirer le profil « ${p.nom} » ?`,
        detail: "Les candidatures restent, sans ce profil.",
        bouton: "Oui, retirer",
        efface: `efface-${p.id}`,
      }))
    )
      return;
    setErreur(null);
    startRetrait(async () => {
      const res = await removeAnnonceProfil(p.id, annonceId);
      if (res.error) setErreur(res.error);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-3">
      {fenetre}
      {profils.length > 0 && (
        <ul className="flex flex-col gap-2">
          {profils.map((p) => (
            <li key={p.id} id={`efface-${p.id}`} className="flex items-center justify-between gap-2 rounded-lg border border-border bg-ink px-3 py-2 text-sm">
              <span>
                {emojiProfil(p)} {p.nom}
                {p.a_deux && <span className="ml-2 text-xs text-text-muted">à deux : la personne saisit aussi son ou sa partenaire</span>}
              </span>
              <button
                type="button"
                onClick={() => retirer(p)}
                disabled={retrait}
                className="rounded-md border border-border-strong px-2 py-0.5 text-xs font-medium text-text hover:border-danger hover:text-danger disabled:opacity-60"
              >
                Retirer
              </button>
            </li>
          ))}
        </ul>
      )}

      {suggestions.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-text-muted">Suggestions :</span>
          {suggestions.map((s) => (
            <button
              key={s.nom}
              type="button"
              onClick={() => {
                setNom(s.nom);
                setADeux(s.a_deux);
              }}
              className="rounded-full border border-border-strong px-3 py-1 text-xs font-medium text-text hover:border-coral/60"
            >
              + {s.nom}
            </button>
          ))}
        </div>
      )}

      <form action={formAction} className="flex flex-wrap items-center gap-3">
        <input
          name="nom"
          value={nom}
          onChange={(e) => setNom(e.target.value)}
          maxLength={60}
          placeholder="Ex. Couple, Agent de sécurité"
          aria-label="Nouveau profil recherché"
          disabled={pending}
          className="min-w-0 flex-1 rounded-lg border border-border bg-ink px-3 py-2 text-sm outline-none focus:border-coral disabled:opacity-60"
        />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="a_deux" checked={aDeux} onChange={(e) => setADeux(e.target.checked)} disabled={pending} />
          À deux (couple)
        </label>
        <Button type="submit" variant="secondary" disabled={pending || !nom.trim()}>
          {pending ? "Ajout..." : "Ajouter le profil"}
        </Button>
      </form>
      {(state?.error || erreur) && <p className="text-sm text-danger">{state?.error ?? erreur}</p>}
    </div>
  );
}
