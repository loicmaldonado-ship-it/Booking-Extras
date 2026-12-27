"use client";

import { useConfirmation } from "@/components/ui/confirmation";
import { useNouveaux } from "@/components/ui/use-nouveaux";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Image from "@/components/ui/image";
import { cn } from "@/lib/cn";
import { uploadFigurantPhoto, deletePhoto } from "@/lib/figurants/actions";
import { ZoomButton, type GalleryPhoto } from "@/components/ui/zoomable-image";
import { MAX_PHOTOS_PAR_FIGURANT, type PhotoType } from "@/lib/figurants/types";
import { compressImage } from "@/lib/media/compress-image";

type PhotoWithUrl = { id: string; type: PhotoType; url?: string };

const TOUS_LES_SLOTS: { key: string; type: PhotoType; label: string }[] = [
  { key: "portrait", type: "portrait", label: "Portrait" },
  { key: "pied", type: "pied", label: "Pied" },
  { key: "autre1", type: "autre", label: "Autre" },
  { key: "autre2", type: "autre", label: "Autre" },
  { key: "selfie", type: "selfie", label: "Selfie" },
  { key: "vehicule", type: "vehicule", label: "Véhicule" },
];

// `partie` (10/12/2026) : les photos de la personne et celle de son véhicule ne sont plus mélangées. « personne » =
// portrait, pied, autres, selfie ; « vehicule » = la photo du véhicule seule, dans la section Véhicule de la fiche.
export function PhotoDropzones({
  figurantId,
  photos: toutesLesPhotos,
  partie = "personne",
}: {
  figurantId: string;
  photos: PhotoWithUrl[];
  partie?: "personne" | "vehicule";
}) {
  const duVehicule = (type: PhotoType) => type === "vehicule";
  const SLOTS = TOUS_LES_SLOTS.filter((slot) => duVehicule(slot.type) === (partie === "vehicule"));
  const photos = toutesLesPhotos.filter((p) => duVehicule(p.type) === (partie === "vehicule"));
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const autrePhotos = photos.filter((p) => p.type === "autre");

  function photoForSlot(key: string, type: PhotoType) {
    if (type !== "autre") return photos.find((p) => p.type === type) ?? null;
    return key === "autre1" ? (autrePhotos[0] ?? null) : (autrePhotos[1] ?? null);
  }

  // Anything not shown in the 5 primary slots (e.g. a second portrait from a
  // re-upload, or a 3rd+ "autre") still needs somewhere to appear and be
  // deletable — nothing should silently disappear from view.
  const shownIds = new Set(SLOTS.map((slot) => photoForSlot(slot.key, slot.type)?.id).filter(Boolean));
  const extraPhotos = photos.filter((p) => !shownIds.has(p.id));

  // Ordre d'affichage (slots puis extras) pour que les flèches ← → du
  // lightbox parcourent les photos dans le même ordre que la grille.
  const orderedPhotos = [
    ...SLOTS.map((slot) => photoForSlot(slot.key, slot.type)).filter(
      (p): p is PhotoWithUrl => !!p && !!p.url
    ),
    ...extraPhotos.filter((p) => p.url),
  ];
  const gallery: GalleryPhoto[] = orderedPhotos.map((p) => ({ src: p.url!, alt: p.type }));
  function galleryIndex(photoId: string) {
    return orderedPhotos.findIndex((p) => p.id === photoId);
  }

  function upload(key: string, type: PhotoType, file: File) {
    setError(null);
    setBusyKey(key);
    startTransition(async () => {
      const compressed = await compressImage(file);
      const fd = new FormData();
      fd.set("type", type);
      fd.set("photo", compressed);
      const result = await uploadFigurantPhoto(figurantId, undefined, fd);
      setBusyKey(null);
      if (result?.error) setError(result.error);
      else router.refresh();
    });
  }

  const { confirmer, fenetre } = useConfirmation();
  // Photo qui vient d'être envoyée : elle passe du flou au net.
  const arrivees = useNouveaux(toutesLesPhotos.map((p) => p.id));

  async function remove(photoId: string) {
    if (!(await confirmer({ titre: "Supprimer cette photo de la fiche ?", efface: `photo-fiche-${photoId}` }))) return;
    startTransition(async () => {
      await deletePhoto(photoId, figurantId);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-3">
      {fenetre}
      <div className={cn("grid gap-4", partie === "vehicule" ? "max-w-[11rem] grid-cols-1" : "grid-cols-2 sm:grid-cols-3 md:grid-cols-5")}>
        {SLOTS.map((slot) => {
          const photo = photoForSlot(slot.key, slot.type);
          const isDragOver = dragKey === slot.key;
          const isBusy = busyKey === slot.key;

          return (
            <div key={slot.key} className="flex flex-col gap-1.5">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragKey(slot.key);
                }}
                onDragLeave={() => setDragKey((k) => (k === slot.key ? null : k))}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragKey(null);
                  const file = e.dataTransfer.files?.[0];
                  if (file) upload(slot.key, slot.type, file);
                }}
                className={cn(
                  "zone-depot relative aspect-square cursor-pointer overflow-hidden rounded-xl border-2 border-dashed bg-ink-raised-2 transition-colors",
                  isDragOver ? "zone-depot-active border-coral bg-coral/10" : "border-border hover:border-coral/60",
                  isBusy && "cursor-wait opacity-60"
                )}
              >
                <button
                  type="button"
                  aria-label={`Choisir une photo : ${slot.label}${slot.key === "autre1" ? " 1" : slot.key === "autre2" ? " 2" : ""}`}
                  disabled={isBusy}
                  onClick={() => inputRefs.current[slot.key]?.click()}
                  className="absolute inset-0 h-full w-full focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-coral disabled:cursor-wait"
                >
                {isDragOver ? (
                  <div className="flex h-full flex-col items-center justify-center gap-1 bg-ink/70 text-center text-sm font-semibold text-text">
                    <span className="text-lg">⤓</span>
                    <span>Lâche ici</span>
                  </div>
                ) : photo?.url ? (
                  <Image
                    key={photo.id}
                    id={`photo-fiche-${photo.id}`}
                    src={photo.url}
                    alt={slot.label}
                    fill
                    sizes="(min-width: 768px) 20vw, (min-width: 640px) 33vw, 50vw"
                    className={cn("object-cover", arrivees.has(photo.id) && "photo-revelee")}
                  />
                ) : (
                  <div className="flex h-full flex-col items-center justify-center gap-1 text-center text-xs text-text-muted">
                    <span className="text-lg">+</span>
                    <span>{isBusy ? "Envoi..." : "Glisser ou cliquer"}</span>
                  </div>
                )}
                </button>
                {photo?.url && (
                  <ZoomButton src={photo.url} alt={slot.label} gallery={gallery} index={galleryIndex(photo.id)} />
                )}
                {photo && (
                  <button
                    type="button"
                    aria-label={`Retirer la photo : ${slot.label}`}
                    onClick={() => remove(photo.id)}
                    className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-ink/80 text-sm text-text hover:bg-coral hover:text-ink"
                  >
                    ×
                  </button>
                )}
                <input
                  ref={(el) => {
                    inputRefs.current[slot.key] = el;
                  }}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) upload(slot.key, slot.type, file);
                    e.target.value = "";
                  }}
                />
              </div>
              <span className="text-center text-xs text-text-muted">{slot.label}</span>
            </div>
          );
        })}
      </div>

      {error && <p className="text-sm text-danger">{error}</p>}

      {partie === "personne" && (
        <span className="text-xs text-text-muted">
          {toutesLesPhotos.length}/{MAX_PHOTOS_PAR_FIGURANT} photos{toutesLesPhotos.length !== photos.length ? " (véhicule compris)" : ""}
        </span>
      )}

      {extraPhotos.length > 0 && (
        <div className="flex flex-col gap-2">
          <span className="text-xs text-text-muted">Photos supplémentaires</span>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5">
            {extraPhotos.map((p) => (
              <div key={p.id} className="relative aspect-square overflow-hidden rounded-xl border border-border bg-ink">
                {p.url && (
                  <Image
                    src={p.url}
                    alt=""
                    fill
                    sizes="(min-width: 768px) 20vw, (min-width: 640px) 33vw, 50vw"
                    className="object-cover"
                  />
                )}
                {p.url && <ZoomButton src={p.url} gallery={gallery} index={galleryIndex(p.id)} />}
                <button
                  type="button"
                  onClick={() => remove(p.id)}
                  className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-ink/80 text-sm text-text hover:bg-coral hover:text-ink"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
