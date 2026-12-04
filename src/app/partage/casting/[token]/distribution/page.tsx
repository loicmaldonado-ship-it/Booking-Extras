import { PrintSheet } from "@/components/documents/print-sheet";
import { PrintButton } from "@/components/documents/print-button";
import { DownloadPdfButton } from "@/components/documents/download-pdf-button";
import { DistributionSheet } from "@/components/casting/distribution-sheet";
import { getListeArtistiqueItems } from "@/lib/casting/liste-artistique";
import { nomDeLOnglet, ongletDemande } from "@/lib/casting/data";
import { getPhotosByFigurantId } from "@/lib/documents/data";
import { photoDocument } from "@/lib/casting/reel-affichage";
import { resolvePartageToken, getCastingDocsVisibilityByToken, getCategorieLienCasting } from "@/lib/partage/data";
import { projetNomPublic } from "@/lib/projets/types";

export const dynamic = "force-dynamic";

const ROLES_PAR_PAGE = 5;

function chunk<T>(items: T[], size: number): T[][] {
  const pages: T[][] = [];
  for (let i = 0; i < items.length; i += size) pages.push(items.slice(i, i + size));
  return pages.length > 0 ? pages : [[]];
}

export default async function PartageDistributionPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ onglet?: string }>;
}) {
  const { token } = await params;
  const onglet = ongletDemande((await searchParams).onglet);
  const [projet, visibility] = await Promise.all([
    resolvePartageToken(token, "casting"),
    getCastingDocsVisibilityByToken(token),
  ]);

  if (!projet || !visibility.distribution) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-semibold">Document indisponible</h1>
        <p className="text-text-muted">Ce document n&apos;est pas (ou plus) partagé sur ce lien.</p>
      </div>
    );
  }

  const items = await getListeArtistiqueItems(projet.id, await getCategorieLienCasting(token), onglet);
  const portraitByFigurant = await getPhotosByFigurantId(items.map((i) => i.entry.figurant_id));
  const portraitUrlByEntry = new Map(
    items.map((i) => [i.entry.id, photoDocument(i.entry, portraitByFigurant.get(i.entry.figurant_id), projet.id, true)?.url ?? null])
  );
  const pages = chunk(items, ROLES_PAR_PAGE);
  const nom = [projetNomPublic(projet), await nomDeLOnglet(projet.id, onglet)].filter(Boolean).join(" · ");

  return (
    <div className="flex flex-col gap-6">
      <div className="print-hide flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Distribution — {nom}</h1>
        <div className="flex flex-wrap gap-3">
          <DownloadPdfButton filename={`distribution-${nom}.pdf`} />
          <PrintButton />
        </div>
      </div>

      {items.length === 0 && (
        <PrintSheet>
          <p className="py-6 text-center text-gray-500">Aucun rôle validé pour l&apos;instant.</p>
        </PrintSheet>
      )}

      {pages.map((page, pageIndex) => (
        <PrintSheet
          key={pageIndex}
          className="break-after-page print:break-after-page"
          pageLabel={pages.length > 1 ? `${pageIndex + 1} / ${pages.length}` : undefined}
        >
          <div className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold text-gray-900">Distribution — {nom}</h2>
            <DistributionSheet items={page} portraitByEntry={portraitUrlByEntry} />
          </div>
        </PrintSheet>
      ))}
    </div>
  );
}
