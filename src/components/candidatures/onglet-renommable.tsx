"use client";

import { useState, useTransition, type ReactNode } from "react";
import Link from "@/components/ui/lien";
import { useRouter } from "next/navigation";
import { renameCandidatureOnglet } from "@/lib/candidatures/actions";
import { cn } from "@/lib/cn";

// Onglet créé sur l'annonce : il se renomme sur place. Le bouton ✎ dans l'onglet (ou un double-clic sur son nom)
// remplace le nom par un champ ; Entrée ou « OK » enregistre, Échap ou « Annuler » referme.
export function OngletRenommable({
  ongletId,
  nom,
  emoji,
  href,
  actif,
  classeCouleur,
  children,
}: {
  ongletId: string;
  nom: string;
  emoji: string;
  href: string;
  actif: boolean;
  // Couleurs de l'onglet (actif ou non), les mêmes que les autres onglets du classeur.
  classeCouleur: string;
  // Le compteur de profils.
  children: ReactNode;
}) {
  const router = useRouter();
  const [edition, setEdition] = useState(false);
  const [valeur, setValeur] = useState(nom);
  const [erreur, setErreur] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const coque = cn("-mb-0.5 flex items-center rounded-t-xl border-2 text-sm font-medium transition-colors", classeCouleur);

  function ouvrir() {
    setValeur(nom);
    setErreur(null);
    setEdition(true);
  }

  function enregistrer() {
    const propre = valeur.trim().replace(/\s+/g, " ");
    if (!propre || pending) return;
    if (propre === nom) {
      setEdition(false);
      return;
    }
    setErreur(null);
    startTransition(async () => {
      try {
        const res = await renameCandidatureOnglet(ongletId, propre);
        if (res?.error) {
          setErreur(res.error);
          return;
        }
        setEdition(false);
        router.refresh();
      } catch {
        setErreur("Impossible de renommer. Réessaie.");
      }
    });
  }

  if (!edition) {
    return (
      <span className={coque}>
        <Link
          href={href}
          aria-current={actif ? "page" : undefined}
          scroll={false}
          title="Double-clic pour renommer"
          onDoubleClick={(e) => {
            e.preventDefault();
            ouvrir();
          }}
          className="flex items-center gap-1.5 py-2 pl-3.5 pr-1.5"
        >
          {emoji} {nom}
          {children}
        </Link>
        <button
          type="button"
          onClick={ouvrir}
          aria-label={`Renommer l'onglet « ${nom} »`}
          title="Renommer cet onglet"
          className="mr-2 rounded-md border border-border-strong bg-ink px-1.5 py-0.5 text-xs font-semibold text-text hover:border-text"
        >
          ✎
        </button>
      </span>
    );
  }

  return (
    <span className={cn(coque, "flex-wrap gap-1.5 border-border border-b-ink bg-ink px-2.5 py-1.5 text-text")}>
      <span aria-hidden>{emoji}</span>
      <input
        autoFocus
        value={valeur}
        maxLength={60}
        size={Math.min(Math.max(valeur.length + 1, 8), 30)}
        disabled={pending}
        onChange={(e) => setValeur(e.target.value)}
        onFocus={(e) => e.currentTarget.select()}
        onKeyDown={(e) => {
          if (e.key === "Enter") enregistrer();
          if (e.key === "Escape") setEdition(false);
        }}
        aria-label={`Nouveau nom de l'onglet « ${nom} »`}
        className="rounded-md border-2 border-border-strong bg-ink px-2 py-0.5 text-sm font-medium outline-none focus:border-coral"
      />
      <button
        type="button"
        onClick={enregistrer}
        disabled={pending || !valeur.trim()}
        className="rounded-full bg-coral px-2.5 py-1 text-xs font-bold text-ink disabled:opacity-40"
      >
        {pending ? "…" : "OK"}
      </button>
      <button
        type="button"
        onClick={() => setEdition(false)}
        disabled={pending}
        className="rounded-full border border-border-strong bg-ink px-2.5 py-1 text-xs font-semibold text-text"
      >
        Annuler
      </button>
      {erreur && (
        <span role="alert" className="basis-full text-xs text-danger">
          {erreur}
        </span>
      )}
    </span>
  );
}
