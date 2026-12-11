import { Logo } from "@/components/ui/logo";
import { PresencePartage } from "@/components/partage/presence-partage";
import { ContenuTenuesCostume } from "@/components/tenues/contenu-tenues-costume";
import { projetNomPublic } from "@/lib/projets/types";
import { projetParLienCostume } from "@/lib/tenues/data";

// Lien de l'équipe costume (sans compte) : propositions de tenues de tout le projet, journée par journée.
export const dynamic = "force-dynamic";
export const metadata = { title: "Propositions de tenues — Booking Extras", robots: { index: false, follow: false }, referrer: "no-referrer" as const };

export default async function PartageTenuesPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ date?: string }>;
}) {
  const { token } = await params;
  const projet = await projetParLienCostume(token);
  if (!projet) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-semibold">Lien introuvable</h1>
        <p className="text-text-muted">Ce lien n&apos;est plus actif. Demande un nouveau lien à l&apos;équipe casting.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PresencePartage token={token} />
      <Logo iconSize={44} />
      <div>
        <h1 className="text-2xl font-semibold">{projetNomPublic(projet)}</h1>
        <p className="mt-1 text-text-muted">Propositions de tenues des figurant·es : valide les photos, mets un avertissement « à revoir » ou écris à la personne.</p>
      </div>

      <ContenuTenuesCostume token={token} projet={projet} demandee={(await searchParams).date} adresse={(d) => `/partage/tenues/${token}?date=${d}`} />
    </div>
  );
}
