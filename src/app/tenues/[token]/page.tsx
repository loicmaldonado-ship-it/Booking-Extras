import { notFound } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Logo } from "@/components/ui/logo";
import { DepotTenues } from "@/components/tenues/depot-tenues";
import { demandeParJeton, demandesDuProjet, moodboard } from "@/lib/tenues/data";
import { formatDateLong } from "@/lib/format-date";
import { projetNomPublic } from "@/lib/projets/types";
import { consigneDefaut } from "@/lib/tenues/types";

// Page de dépôt d'une personne (sans compte : le lien personnel fait foi).
export const dynamic = "force-dynamic";
export const metadata = { title: "Tes propositions de tenues — Booking Extras", robots: { index: false, follow: false }, referrer: "no-referrer" as const };

export default async function DepotTenuesPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const demande = await demandeParJeton(token);
  if (!demande) notFound();
  const [[detail], images] = await Promise.all([
    demandesDuProjet(demande.projet_id, demande.date, demande.id),
    moodboard(demande.projet_id, demande.date),
  ]);
  if (!detail) notFound();

  return (
    <div className="flex flex-col gap-6">
      <Logo iconSize={40} />
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-text-muted">{projetNomPublic(demande.projets)}</p>
        <h1 className="text-2xl font-semibold">Tes propositions de tenues</h1>
        <p className="mt-1 text-text-muted">Pour ta journée du {formatDateLong(demande.date)}</p>
      </div>
      <Card className="flex flex-col gap-2">
        <p className="whitespace-pre-wrap text-sm">{demande.consigne || consigneDefaut(demande.minimum)}</p>
      </Card>
      <DepotTenues token={token} demande={detail} moodboard={images} />
      <p className="text-xs text-text-muted">Ce lien est personnel : ne le partage pas. Tes photos ne sont vues que par l&apos;équipe du film.</p>
    </div>
  );
}
