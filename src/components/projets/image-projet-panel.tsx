"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Image from "@/components/ui/image";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ACCEPT_IMAGES, prepareImage } from "@/lib/media/compress-image";
import { removeProjetImage, updateProjetImage } from "@/lib/projets/image-actions";

// Image du projet : celle de sa carte sur la page Projets. Sans image, la carte montre le logo de la production
// (documents), sinon la photo des annonces, sinon les initiales du projet.
export function ImageProjetPanel({ projetId, imageUrl }: { projetId: string; imageUrl: string | null }) {
  const router = useRouter();
  const fichier = useRef<HTMLInputElement>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function envoyer(f: File | undefined) {
    if (!f) return;
    setErreur(null);
    startTransition(async () => {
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

  function retirer() {
    setErreur(null);
    startTransition(async () => {
      const r = await removeProjetImage(projetId);
      if (r?.error) setErreur(r.error);
      else router.refresh();
    });
  }

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Image du projet</h2>
          <p className="mt-1 text-sm text-text-muted">
            Affichée sur la carte du projet, pour l&apos;équipe seulement. Sans image, la carte montre le logo des
            documents, sinon la photo des annonces.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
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
          <Button type="button" variant="secondary" disabled={pending} onClick={() => fichier.current?.click()}>
            {pending ? "Envoi…" : imageUrl ? "📷 Changer l’image" : "📷 Ajouter une image"}
          </Button>
          {imageUrl && (
            <Button type="button" variant="ghostDanger" disabled={pending} onClick={retirer}>
              Retirer
            </Button>
          )}
        </div>
      </div>
      {erreur && (
        <p role="alert" className="text-sm text-danger">
          {erreur}
        </p>
      )}
      {imageUrl ? (
        <div className="relative aspect-[16/9] w-full max-w-sm overflow-hidden rounded-xl border border-border-strong bg-ink-raised-2">
          <Image src={imageUrl} alt="Image du projet" fill sizes="384px" className="object-cover" />
        </div>
      ) : (
        <p className="text-sm text-text-muted">Aucune image pour l&apos;instant.</p>
      )}
    </Card>
  );
}
