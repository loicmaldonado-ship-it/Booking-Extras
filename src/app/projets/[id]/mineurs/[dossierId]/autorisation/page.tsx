import { notFound } from "next/navigation";
import { getMinorPreparation } from "@/lib/drieets/data";
import { MODELES_DRIEETS } from "@/lib/minors/commissions";
import { ageOnDate } from "@/lib/minors/model";
import { AutorisationDocument } from "@/components/minors/autorisation-document";
import { PrintButton } from "@/components/documents/print-button";
import { AnchorButton, ButtonLink } from "@/components/ui/button";
export const dynamic = "force-dynamic";


// Autorisation parentale pré-remplie, sur le modèle officiel de la DRIEETS d'Île-de-France (« Autorisation
// parentale », page « Enfants du spectacle » du 22/11/2026) : mêmes rubriques, même engagement, mêmes signatures.
// Ce que le site connaît est écrit ; le reste garde ses pointillés, à compléter à la main avant signature.
export default async function MinorAuthorizationPage({ params }: { params: Promise<{ id: string; dossierId: string }> }) {
  const { id, dossierId } = await params;
  const result = await getMinorPreparation(id, dossierId);
  if (!result) notFound();
  const data = result.data;
  const plusDe13 = data ? (ageOnDate(data.child.date_naissance, data.dossier.tournage_debut ?? undefined) ?? 0) >= 13 : false;
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div className="print-hide flex flex-col gap-3">
        <ButtonLink variant="ghost" taille="petit" className="self-start" href={`/projets/${id}/mineurs?enfant=${data?.child.id ?? ""}#dossier`}>← Dossier de l’enfant</ButtonLink>
        <h1 className="text-2xl font-semibold">Autorisation parentale pré-remplie</h1>
        <p className="text-sm text-text-muted">Reprend le modèle officiel de la DRIEETS d’Île-de-France. Un seul document, signé par les deux représentants{plusDe13 ? " et par l’enfant (plus de 13 ans)" : ""}. Complète à la main les lignes en pointillés, puis fais signer.</p>
        <AnchorButton variant="secondary" taille="petit" className="self-start" href={MODELES_DRIEETS[0].url} target="_blank" rel="noreferrer">⬇️ Modèle vierge officiel (Word, site de la DRIEETS)</AnchorButton>
      </div>
      {result.errors.length > 0 || !data ? (
        <div role="alert" className="rounded-xl border-2 border-border-strong p-4">
          <p className="font-semibold">Il manque des informations pour pré-remplir l’autorisation :</p>
          <ul className="mt-2 list-disc pl-5 text-sm">{result.errors.map((e) => <li key={e}>{e}</li>)}</ul>
        </div>
      ) : (
        <>
          <PrintButton />
          <AutorisationDocument data={data} />
        </>
      )}
    </div>
  );
}
