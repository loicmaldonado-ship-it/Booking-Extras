"use client";

import Image from "@/components/ui/image";
import { useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { PHOTO_TYPE_LABELS } from "@/lib/figurants/photo-labels";
import type { PhotoType } from "@/lib/figurants/types";

const MAX = 3;

// Choix des photos de la fiche mensu (08/12/2026, demande de Loïc) : par défaut portrait, pied, selfie ; ici on coche
// jusqu'à 3 photos, dans l'ordre où elles seront sur la fiche. Le choix passe dans l'adresse (?photos=…), donc le PDF
// et l'impression reprennent exactement ce qu'on voit. Rien n'est enregistré sur la fiche de la personne.
export function ChoixPhotosFiche({
  photos,
  surLaFiche,
  choixManuel,
}: {
  photos: { id: string; url: string | null; type: PhotoType }[];
  surLaFiche: string[];
  choixManuel: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [ouvert, setOuvert] = useState(false);
  const [enCours, demarrer] = useTransition();
  const [alerte, setAlerte] = useState("");

  function appliquer(ids: string[]) {
    setAlerte("");
    demarrer(() => router.replace(ids.length > 0 ? `${pathname}?photos=${ids.join(",")}` : pathname, { scroll: false }));
  }

  function basculer(id: string) {
    if (surLaFiche.includes(id)) appliquer(surLaFiche.filter((x) => x !== id));
    else if (surLaFiche.length >= MAX) setAlerte(`${MAX} photos au plus : retire d'abord une photo de la fiche.`);
    else appliquer([...surLaFiche, id]);
  }

  if (photos.length === 0) return null;

  return (
    <div className="print-hide flex flex-col gap-3 rounded-lg border border-border-strong bg-ink p-3">
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="ghost" taille="petit" aria-expanded={ouvert} onClick={() => setOuvert((o) => !o)}>
          🖼️ {ouvert ? "Fermer le choix des photos" : "Choisir les photos"}
        </Button>
        <span className="text-sm text-text-muted">
          {choixManuel ? "Photos choisies à la main." : "Par défaut : portrait, pied, selfie."}
        </span>
        {choixManuel && (
          <Button type="button" variant="ghost" taille="petit" disabled={enCours} onClick={() => appliquer([])}>
            ↺ Remettre par défaut
          </Button>
        )}
        {enCours && <span className="text-sm text-text-muted">Mise à jour…</span>}
      </div>

      {ouvert && (
        <>
          <p className="text-sm text-text-muted">
            Clique sur une photo pour la mettre sur la fiche ou l&apos;en retirer ({MAX} au plus, dans l&apos;ordre des clics).
          </p>
          {alerte && (
            <p role="alert" className="text-sm font-medium text-danger">
              {alerte}
            </p>
          )}
          <ul className="flex flex-wrap gap-3">
            {photos.map((p) => {
              const rang = surLaFiche.indexOf(p.id);
              const choisie = rang !== -1;
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    aria-pressed={choisie}
                    data-forme="libre"
                    disabled={enCours}
                    onClick={() => basculer(p.id)}
                    className={cn(
                      "flex w-28 flex-col overflow-hidden rounded-lg border-2 text-left text-xs transition-colors disabled:opacity-60",
                      choisie ? "border-text bg-coral/15" : "border-border-strong hover:border-text"
                    )}
                  >
                    <span className="relative block h-32 w-full bg-ink/40">
                      {p.url && <Image src={p.url} alt={PHOTO_TYPE_LABELS[p.type]} fill sizes="112px" className="object-cover" />}
                      {choisie && (
                        <span className="absolute left-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-text text-sm font-bold text-ink">
                          {rang + 1}
                        </span>
                      )}
                    </span>
                    <span className="flex flex-col px-2 py-1">
                      <span className="font-medium">{PHOTO_TYPE_LABELS[p.type]}</span>
                      <span className={cn("whitespace-nowrap", choisie ? "font-semibold" : "text-text-muted")}>
                        {choisie ? `✓ Sur la fiche (${rang + 1})` : "＋ Ajouter"}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
