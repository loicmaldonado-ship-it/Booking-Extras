"use client";

import { useConfirmation } from "@/components/ui/confirmation";
import Link from "@/components/ui/lien";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/cn";
import { ACCEPT_IMAGES, prepareImage } from "@/lib/media/compress-image";
import { removeProjetImage, updateProjetImage } from "@/lib/projets/image-actions";
import type { ImageProjet } from "@/lib/projets/rangement";
import { VisuelProjet, fondVisuelProjet } from "@/components/projets/visuel-projet";

// Visuel d'un projet qu'on peut changer sur place : bouton « 📷 » ou image glissée dessus ; « Retirer » seulement
// pour l'image ajoutée au projet (le logo des documents et la photo des annonces se règlent dans leurs blocs).
export function ImageProjetModifiable({
  projetId,
  nom,
  image,
  couleur,
  href,
  sizes,
  retirable = false,
  className,
  children,
}: {
  projetId: string;
  nom: string;
  image: ImageProjet | null;
  couleur: string | null;
  // Avec un lien, cliquer sur l'image ouvre le projet.
  href?: string;
  sizes: string;
  retirable?: boolean;
  className?: string;
  // Étiquettes posées sur l'image (type, confidentiel…).
  children?: ReactNode;
}) {
  const router = useRouter();
  const fichier = useRef<HTMLInputElement>(null);
  const [envoi, startEnvoi] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  const [depot, setDepot] = useState(false);

  function envoyer(f: File | undefined) {
    if (!f) return;
    setErreur(null);
    startEnvoi(async () => {
      const prepare = await prepareImage(f);
      if ("error" in prepare) {
        setErreur(prepare.error);
        return;
      }
      const fd = new FormData();
      fd.set("photo", prepare.file);
      const r = await updateProjetImage(projetId, fd);
      if (r?.error) setErreur(r.error);
      else router.refresh();
    });
  }

  const { confirmer, fenetre } = useConfirmation();

  async function retirer() {
    if (!(await confirmer({ titre: "Supprimer l'image du projet ?" }))) return;
    setErreur(null);
    startEnvoi(async () => {
      const r = await removeProjetImage(projetId);
      if (r?.error) setErreur(r.error);
      else router.refresh();
    });
  }

  const visuel = <VisuelProjet nom={nom} image={image} sizes={sizes} />;
  const petit =
    "rounded-full border-2 border-text bg-ink px-3 py-1 text-xs font-semibold shadow-sm transition-colors hover:bg-ink-raised disabled:opacity-60";

  return (
    <div
      className={cn("zone-depot relative overflow-hidden", depot && "zone-depot-active ring-4 ring-inset ring-coral", className)}
      style={{ backgroundColor: fondVisuelProjet(nom, image, couleur) }}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setDepot(true);
      }}
      onDragLeave={() => setDepot(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDepot(false);
        envoyer(e.dataTransfer.files?.[0]);
      }}
    >
      {fenetre}
      {href ? (
        <Link href={href} aria-label={`Ouvrir le projet ${nom}`} className="absolute inset-0 block">
          {visuel}
        </Link>
      ) : (
        <div className="absolute inset-0">{visuel}</div>
      )}

      {children && <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap gap-1.5">{children}</div>}

      <input
        ref={fichier}
        type="file"
        accept={ACCEPT_IMAGES}
        className="hidden"
        onChange={(e) => {
          envoyer(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <div className="absolute bottom-3 right-3 flex flex-wrap justify-end gap-2">
        {retirable && image?.source === "image" && (
          <button type="button" disabled={envoi} onClick={retirer} className={cn(petit, "text-danger")}>
            Retirer l’image
          </button>
        )}
        <button type="button" disabled={envoi} onClick={() => fichier.current?.click()} className={cn(petit, "text-text")}>
          {envoi ? "Envoi…" : image?.source === "image" ? "📷 Changer l’image" : "📷 Ajouter une image"}
        </button>
      </div>
      {depot && (
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-ink/85 text-sm font-bold text-text">
          Dépose l’image ici
        </span>
      )}
      {erreur && (
        <p role="alert" className="absolute inset-x-3 top-3 rounded-lg border border-danger bg-ink px-3 py-2 text-sm text-danger">
          {erreur}
        </p>
      )}
    </div>
  );
}
