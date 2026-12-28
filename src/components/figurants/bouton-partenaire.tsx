"use client";

import Image from "@/components/ui/image";
import { useState } from "react";
import { nomComplet } from "@/lib/noms";
import { PreviewModal, type PreviewItem } from "@/components/figurants/figurant-preview-modal";

// Couple (candidature à deux) : « 👫 avec Prénom NOM », avec le visage du ou de la partenaire. Un clic ouvre son aperçu
// dans une fenêtre, sans quitter la page (28/12/2026, demande de Loïc : « qu'on voie le partenaire sans que ça nous
// envoie sur une autre page »). La fenêtre garde son lien « Fiche complète ».
// `items` : la liste de la page (journée de booking…) quand le ou la partenaire y figure — l'aperçu montre alors aussi
// son booking du jour ; sinon l'aperçu de sa seule fiche.
export function BoutonPartenaire({
  partenaire,
  items,
  taille = "normal",
  className = "",
}: {
  partenaire: PreviewItem;
  items?: PreviewItem[];
  taille?: "normal" | "grand";
  className?: string;
}) {
  const [ouvert, setOuvert] = useState(false);
  const dansLaListe = items ? items.findIndex((i) => i.id === partenaire.id) : -1;
  const liste = dansLaListe >= 0 ? [items![dansLaListe]] : [partenaire];
  const nom = nomComplet(partenaire);
  const photo = taille === "grand" ? "h-16 w-14" : "h-10 w-8";
  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOuvert(true);
        }}
        aria-haspopup="dialog"
        title={`Voir ${nom} sans quitter la page`}
        className={`flex max-w-full items-center gap-2 self-start rounded-xl border border-border-strong bg-ink py-1 pl-1 pr-2.5 text-left text-xs font-semibold text-text hover:border-text ${className}`}
      >
        <span className={`relative ${photo} shrink-0 overflow-hidden rounded-lg bg-ink-raised-2`}>
          {partenaire.portraitUrl && <Image src={partenaire.portraitUrl} alt="" fill sizes="56px" className="object-cover" />}
        </span>
        <span className="min-w-0 break-words leading-tight">
          <span className="block text-[11px] font-medium text-text-muted">👫 En couple avec</span>
          {nom}
        </span>
      </button>
      {ouvert && <PreviewModal items={liste} index={0} onIndexChange={() => {}} onClose={() => setOuvert(false)} />}
    </>
  );
}
