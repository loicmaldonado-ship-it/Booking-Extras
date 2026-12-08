import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireProjetAccess } from "@/lib/auth/session";
import { getPhotosByFigurantId, idsPhotosChoisies, photosChoisissablesFiche, photosFicheMensu } from "@/lib/documents/data";
import { ChoixPhotosFiche } from "@/components/documents/choix-photos-fiche";
import { computeAge } from "@/lib/documents/fields";
import { PrintSheet } from "@/components/documents/print-sheet";
import { PrintButton } from "@/components/documents/print-button";
import { DownloadPdfButton } from "@/components/documents/download-pdf-button";
import { MensurationSheet, mensurationRows } from "@/components/documents/mensuration-sheet";
import { CopierFicheMensu } from "@/components/casting/copier-fiche-mensu";
import { ButtonLink } from "@/components/ui/button";
import { nomComplet } from "@/lib/noms";
import { CATEGORIE_CACHET_LABELS, type CategorieCachet } from "@/lib/casting/types";
import type { Figurant } from "@/lib/figurants/types";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Fiche mensurations + contact d'un profil validé en silhouette ou doublure : à envoyer vite (PDF ou texte copié).
export default async function FicheMensuCastingPage({
  params,
  searchParams,
}: {
  params: Promise<{ entryId: string }>;
  searchParams: Promise<{ photos?: string }>;
}) {
  const { entryId } = await params;
  const choix = idsPhotosChoisies((await searchParams).photos);
  if (!UUID.test(entryId)) notFound();
  const supabase = createAdminClient();
  const { data: entry } = await supabase
    .from("casting_entries")
    .select("id, projet_id, figurant_id, statut, casting_roles(nom, categorie_cachet), projets(nom)")
    .eq("id", entryId)
    .maybeSingle<{
      id: string;
      projet_id: string;
      figurant_id: string;
      statut: string;
      casting_roles: { nom: string; categorie_cachet: CategorieCachet } | null;
      projets: { nom: string } | null;
    }>();
  if (!entry || !entry.casting_roles) notFound();
  await requireProjetAccess(entry.projet_id);

  const { data: figurant } = await supabase.from("figurants").select("*").eq("id", entry.figurant_id).maybeSingle<Figurant>();
  if (!figurant) notFound();
  const toutes = (await getPhotosByFigurantId([figurant.id], supabase)).get(figurant.id);
  const photos = photosFicheMensu(toutes, entry.projet_id, choix);
  const possibles = photosChoisissablesFiche(toutes, entry.projet_id);

  const role = `${CATEGORIE_CACHET_LABELS[entry.casting_roles.categorie_cachet]} « ${entry.casting_roles.nom} »`;
  const age = computeAge(figurant.date_naissance);
  const coordonnees = [figurant.telephone, figurant.email, figurant.ville, age !== null ? `${age} ans` : null].filter(Boolean);
  const mensurations = mensurationRows(figurant).filter(([, v]) => v);
  const texte = [
    `${nomComplet(figurant)} — ${role}${entry.projets?.nom ? ` (${entry.projets.nom})` : ""}`,
    figurant.telephone ? `Tél : ${figurant.telephone}` : null,
    figurant.email ? `Email : ${figurant.email}` : null,
    age !== null ? `Âge : ${age} ans` : null,
    mensurations.length > 0 ? "" : null,
    ...mensurations.map(([label, valeur]) => `${label} : ${valeur}`),
  ]
    .filter((l) => l !== null)
    .join("\n");

  return (
    <div className="flex flex-col gap-4">
      <div className="print-hide flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <ButtonLink variant="ghost" taille="petit" href="/casting" className="self-start">
            ← Casting
          </ButtonLink>
          <h1 className="text-2xl font-semibold">📏 Fiche mensu — {nomComplet(figurant)}</h1>
          <p className="text-sm text-text-muted">
            {role}
            {entry.statut !== "valide" && " · pas encore validé·e"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <CopierFicheMensu texte={texte} />
          <DownloadPdfButton filename={`fiche-mensu-${figurant.prenom}-${figurant.nom}.pdf`} orientation="landscape" />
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
            <>
              <p className="mt-0.5 text-sm font-semibold text-gray-800">{role}</p>
              {coordonnees.length > 0 && <p className="mt-0.5 text-sm text-gray-600">{coordonnees.join(" · ")}</p>}
            </>
          }
        />
      </PrintSheet>
    </div>
  );
}
