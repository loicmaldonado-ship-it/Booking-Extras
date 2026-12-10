"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { renameCandidatureOnglet } from "@/lib/candidatures/actions";

import { Button } from "@/components/ui/button";

// « ✎ Renommer » au bout du classeur, quand l'onglet ouvert est un onglet créé sur cette annonce.
export function RenommerOnglet({ ongletId, nomActuel }: { ongletId: string; nomActuel: string }) {
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const [nom, setNom] = useState(nomActuel);
  const [erreur, setErreur] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function ouvrir() {
    setNom(nomActuel);
    setErreur(null);
    setOuvert(true);
  }

  function enregistrer() {
    const propre = nom.trim();
    if (!propre) return;
    if (propre === nomActuel) {
      setOuvert(false);
      return;
    }
    setErreur(null);
    startTransition(async () => {
      const res = await renameCandidatureOnglet(ongletId, propre);
      if (res?.error) {
        setErreur(res.error);
        return;
      }
      setOuvert(false);
      router.refresh();
    });
  }

  if (!ouvert) {
    return (
      <button
        type="button"
        onClick={ouvrir}
        title={`Renommer l'onglet « ${nomActuel} »`}
        className="rounded-t-xl px-3 py-2 text-xs font-medium text-text-muted hover:text-text"
      >
        ✎ Renommer
      </button>
    );
  }
  return (
    <div className="flex items-center gap-1.5 px-1 py-1">
      <input
        autoFocus
        value={nom}
        maxLength={60}
        onChange={(e) => setNom(e.target.value)}
        onFocus={(e) => e.currentTarget.select()}
        onKeyDown={(e) => {
          if (e.key === "Enter") enregistrer();
          if (e.key === "Escape") setOuvert(false);
        }}
        aria-label={`Nouveau nom de l'onglet « ${nomActuel} »`}
        className="w-40 rounded-lg border border-border-strong bg-ink px-2 py-1 text-xs outline-none focus:border-coral"
      />
      <button
        type="button"
        onClick={enregistrer}
        disabled={pending || !nom.trim()}
        className="rounded-full bg-coral px-2.5 py-1 text-xs font-semibold text-ink disabled:opacity-40"
      >
        Enregistrer
      </button>
      <Button variant="ghost" taille="petit" type="button" onClick={() => setOuvert(false)}>
        Annuler
      </Button>
      {erreur && <span className="text-xs text-danger">{erreur}</span>}
    </div>
  );
}
