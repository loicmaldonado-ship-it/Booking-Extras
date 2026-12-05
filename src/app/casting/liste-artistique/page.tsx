import { PrintSheet } from "@/components/documents/print-sheet";
import { PrintButton } from "@/components/documents/print-button";
import { DownloadPdfButton } from "@/components/documents/download-pdf-button";
import { AnchorButton } from "@/components/ui/button";
import { BandeauProjet } from "@/components/projets/bandeau-projet";
import { ButtonLink } from "@/components/ui/button";
import { ListeArtistiqueSheet } from "@/components/casting/liste-artistique-sheet";
import { getListeArtistiqueItems } from "@/lib/casting/liste-artistique";
import { getPhotosByFigurantId } from "@/lib/documents/data";
import { photoDocument } from "@/lib/casting/reel-affichage";
import { getCurrentProjetId } from "@/lib/projet-context";
import { requireProjetAccess } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const ROLES_PAR_PAGE = 10;

function chunk<T>(items: T[], size: number): T[][] {
  const pages: T[][] = [];
  for (let i = 0; i < items.length; i += size) pages.push(items.slice(i, i + size));
  return pages.length > 0 ? pages : [[]];
}

export default async function ListeArtistiquePage() {
  const projetId = await getCurrentProjetId();
  await requireProjetAccess(projetId);
  if (!projetId) {
    return <p className="text-text-muted">Choisis un projet depuis Casting.</p>;
  }

  const supabase = createAdminClient();
  const [{ data: projet }, items] = await Promise.all([
    supabase.from("projets").select("nom").eq("id", projetId).single(),
    getListeArtistiqueItems(projetId),
  ]);

  const portraitByFigurant = await getPhotosByFigurantId(items.map((i) => i.entry.figurant_id));
  const portraitUrlByEntry = new Map(
    items.map((i) => [i.entry.id, photoDocument(i.entry, portraitByFigurant.get(i.entry.figurant_id), projetId)?.url ?? null])
  );
  const pages = chunk(items, ROLES_PAR_PAGE);

  return (
    <div className="flex flex-col gap-6">
      <BandeauProjet
        className="print-hide"
        surtitre={
          <>
            <ButtonLink variant="ghost" taille="petit" className="normal-case tracking-normal" href="/casting">
              ← Casting
            </ButtonLink>
            📋 Liste artistique
          </>
        }
        nom={projet?.nom ?? ""}
        infos={<span>{items.length} rôle{items.length > 1 ? "s" : ""} validé{items.length > 1 ? "s" : ""}</span>}
        actions={
          <>
            <AnchorButton href={`/casting/liste-artistique/export?projet_id=${projetId}`} variant="secondary">
              Télécharger Excel
            </AnchorButton>
            <DownloadPdfButton filename={`liste-artistique-${projet?.nom ?? "projet"}.pdf`} orientation="landscape" />
            <PrintButton />
          </>
        }
      />

      {items.length === 0 ? (
        <PrintSheet orientation="landscape">
          <p className="py-6 text-center text-gray-500">Aucun rôle validé pour l&apos;instant.</p>
        </PrintSheet>
      ) : (
        pages.map((page, pageIndex) => (
          <PrintSheet
            key={pageIndex}
            orientation="landscape"
            className="break-after-page print:break-after-page"
            pageLabel={pages.length > 1 ? `${pageIndex + 1} / ${pages.length}` : undefined}
          >
            <div className="flex flex-col gap-3">
              <h2 className="text-lg font-semibold text-gray-900">Liste artistique — {projet?.nom}</h2>
              <ListeArtistiqueSheet items={page} portraitByEntry={portraitUrlByEntry} />
            </div>
          </PrintSheet>
        ))
      )}
    </div>
  );
}
