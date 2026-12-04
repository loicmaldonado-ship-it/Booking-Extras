import { PrintSheet } from "@/components/documents/print-sheet";
import { PrintButton } from "@/components/documents/print-button";
import { DownloadPdfButton } from "@/components/documents/download-pdf-button";
import { FicheRoleValideSheet } from "@/components/casting/fiche-role-valide-sheet";
import { getCastingRoles, getCastingEntries, nomDeLOnglet, ongletDemande } from "@/lib/casting/data";
import { getPhotosByFigurantId } from "@/lib/documents/data";
import { photoDocument } from "@/lib/casting/reel-affichage";
import { resolvePartageToken, getCastingDocsVisibilityByToken, getCategorieLienCasting } from "@/lib/partage/data";
import { projetNomPublic } from "@/lib/projets/types";

export const dynamic = "force-dynamic";

export default async function PartageFichesRolesPage({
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

  if (!projet || !visibility.fichesRoles) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-semibold">Document indisponible</h1>
        <p className="text-text-muted">Ce document n&apos;est pas (ou plus) partagé sur ce lien.</p>
      </div>
    );
  }

  const [roles, entries] = await Promise.all([getCastingRoles(projet.id, await getCategorieLienCasting(token), onglet), getCastingEntries(projet.id)]);
  const entriesByRole = new Map<string, typeof entries>();
  for (const e of entries) {
    const list = entriesByRole.get(e.role_id) ?? [];
    list.push(e);
    entriesByRole.set(e.role_id, list);
  }

  const fiches = roles
    .map((role) => ({ role, entry: (entriesByRole.get(role.id) ?? []).find((e) => e.statut === "valide") ?? null }))
    .filter((f): f is { role: (typeof roles)[number]; entry: NonNullable<typeof f.entry> } => !!f.entry);

  const portraitByFigurant = await getPhotosByFigurantId(fiches.map((f) => f.entry.figurant_id));
  const nom = [projetNomPublic(projet), await nomDeLOnglet(projet.id, onglet)].filter(Boolean).join(" · ");

  return (
    <div className="flex flex-col gap-6">
      <div className="print-hide flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Fiches rôles validés — {nom}</h1>
        <div className="flex flex-wrap gap-3">
          <DownloadPdfButton filename={`fiches-roles-valides-${nom}.pdf`} />
          <PrintButton />
        </div>
      </div>

      {fiches.length === 0 && (
        <PrintSheet>
          <p className="py-6 text-center text-gray-500">Aucun rôle validé pour l&apos;instant.</p>
        </PrintSheet>
      )}

      {fiches.map(({ role, entry }, i) => (
        <PrintSheet
          key={role.id}
          fixedHeight
          className="break-after-page print:break-after-page"
          pageLabel={fiches.length > 1 ? `${i + 1} / ${fiches.length}` : undefined}
        >
          <FicheRoleValideSheet
            role={role}
            entry={entry}
            portraitUrl={photoDocument(entry, portraitByFigurant.get(entry.figurant_id), projet.id, true)?.url ?? null}
            hideContact={visibility.fichesRolesMasquerContact}
          />
        </PrintSheet>
      ))}
    </div>
  );
}
