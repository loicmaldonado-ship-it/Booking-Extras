import { notFound } from "next/navigation";
import { bearerDossier, dossierContents } from "@/lib/minors/dossiers";
import { createAdminClient } from "@/lib/supabase/admin";
import { AutorisationDocument } from "@/components/minors/autorisation-document";
import { PrintButton } from "@/components/documents/print-button";
import { ButtonLink } from "@/components/ui/button";
export const dynamic = "force-dynamic";
export const metadata = { title: "Autorisation parentale — Booking Extras", robots: { index: false, follow: false }, referrer: "no-referrer" as const };

// L'autorisation pré-remplie, côté parents (même lien privé que le dépôt) : à imprimer, compléter, signer, puis déposer.
export default async function AutorisationParents({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const access = await bearerDossier(token, "upload"); if (!access) notFound();
  const admin = createAdminClient();
  const [content, project, child] = await Promise.all([
    dossierContents(access.dossier),
    admin.from("projets").select("nom,societe_production,lieu").eq("id", access.dossier.projet_id).maybeSingle(),
    admin.from("figurants").select("prenom,nom,date_naissance,adresse,code_postal,ville").eq("id", access.dossier.figurant_id).maybeSingle(),
  ]);
  if (!content.guardians || !project.data || !child.data) notFound();
  return <div className="mx-auto flex max-w-3xl flex-col gap-5 px-4 py-10">
    <div className="print-hide flex flex-col gap-3">
      <ButtonLink variant="ghost" taille="petit" className="self-start" href={`/mineurs/depot/${token}`}>← Retour au dépôt des documents</ButtonLink>
      <h1 className="text-2xl font-semibold">Autorisation parentale</h1>
      <p className="text-sm">Imprimez ce document, complétez les lignes en pointillés, faites-le signer par les deux représentants légaux{" "}(et par votre enfant s’il a plus de 13 ans, avec la mention « avis favorable »), puis déposez-le en photo ou en PDF.</p>
      <PrintButton />
    </div>
    <AutorisationDocument data={{ project: project.data, child: child.data, dossier: access.dossier, guardians: content.guardians }} />
  </div>;
}
