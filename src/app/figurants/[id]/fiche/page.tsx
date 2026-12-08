import { notFound } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  getFutureBookingsByFigurant,
  getPhotosByFigurantId,
  idsPhotosChoisies,
  photosChoisissablesFiche,
  photosFicheMensu,
} from "@/lib/documents/data";
import { ChoixPhotosFiche } from "@/components/documents/choix-photos-fiche";
import { computeAge } from "@/lib/documents/fields";
import { PrintSheet } from "@/components/documents/print-sheet";
import { PrintButton } from "@/components/documents/print-button";
import { DownloadPdfButton } from "@/components/documents/download-pdf-button";
import { MensurationSheet } from "@/components/documents/mensuration-sheet";
import { BackLink } from "@/components/ui/back-link";
import type { Figurant } from "@/lib/figurants/types";

export default async function FigurantFichePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ photos?: string }>;
}) {
  const { id } = await params;
  const choix = idsPhotosChoisies((await searchParams).photos);
  const supabase = await createServerSupabaseClient();

  const { data: figurant } = await supabase
    .from("figurants")
    .select("*")
    .eq("id", id)
    .single<Figurant>();

  if (!figurant) notFound();

  const today = new Date().toISOString().slice(0, 10);
  const [photosByFigurant, futureBookingsByFigurant] = await Promise.all([
    getPhotosByFigurantId([id], supabase),
    getFutureBookingsByFigurant([id], today, supabase),
  ]);
  const photos = photosFicheMensu(photosByFigurant.get(id), undefined, choix);
  const possibles = photosChoisissablesFiche(photosByFigurant.get(id));
  const age = computeAge(figurant.date_naissance);

  const coordonnees = [
    figurant.telephone,
    figurant.email,
    figurant.ville,
    age !== null ? `${age} ans` : null,
  ].filter(Boolean);

  return (
    <div className="flex flex-col gap-4">
      <BackLink href={`/figurants/${id}`} label="Retour au profil" />

      <div className="print-hide flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Fiche mensuration</h1>
        <div className="flex flex-wrap gap-3">
          <DownloadPdfButton
            filename={`fiche-mensuration-${figurant.prenom}-${figurant.nom}.pdf`}
            orientation="landscape"
          />
          <PrintButton />
        </div>
      </div>

      <ChoixPhotosFiche
        photos={possibles.map((p) => ({ id: p.id, url: p.url, type: p.type }))}
        surLaFiche={photos.map((p) => p.id)}
        choixManuel={photos.length > 0 && choix.length > 0}
      />

      <PrintSheet orientation="landscape">
        <MensurationSheet
          figurant={figurant}
          photos={photos}
          header={
            coordonnees.length > 0 ? (
              <p className="mt-0.5 text-sm text-gray-600">{coordonnees.join(" · ")}</p>
            ) : undefined
          }
          futureBookings={futureBookingsByFigurant.get(id) ?? []}
        />
      </PrintSheet>
    </div>
  );
}
