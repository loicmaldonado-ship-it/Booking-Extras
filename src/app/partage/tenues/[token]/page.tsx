import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Logo } from "@/components/ui/logo";
import { ZoomableImage } from "@/components/ui/zoomable-image";
import { PresencePartage } from "@/components/partage/presence-partage";
import { SuiviTenuesCostume } from "@/components/tenues/suivi-tenues-costume";
import { createAdminClient } from "@/lib/supabase/admin";
import { cn } from "@/lib/cn";
import { formatDateShort } from "@/lib/format-date";
import { projetNomPublic } from "@/lib/projets/types";
import { demandesDuProjet, moodboard, projetParLienCostume } from "@/lib/tenues/data";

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

  // Journées où des demandes existent ; par défaut la prochaine (ou la dernière si tout est passé).
  const { data: lignes } = await createAdminClient().from("tenue_demandes").select("date").eq("projet_id", projet.id).order("date");
  const dates = Array.from(new Set((lignes ?? []).map((l) => l.date as string)));
  const demandee = (await searchParams).date;
  const aujourdhui = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
  const date = demandee && dates.includes(demandee) ? demandee : dates.find((d) => d >= aujourdhui) ?? dates[dates.length - 1] ?? null;

  const [demandes, images] = date ? await Promise.all([demandesDuProjet(projet.id, date), moodboard(projet.id, date)]) : [[], []];
  const galerie = images.filter((i) => i.url).map((i) => ({ src: i.url!, alt: "Moodboard" }));

  return (
    <div className="flex flex-col gap-6">
      <PresencePartage token={token} />
      <Logo iconSize={44} />
      <div>
        <h1 className="text-2xl font-semibold">{projetNomPublic(projet)}</h1>
        <p className="mt-1 text-text-muted">Propositions de tenues des figurant·es : valide les photos, mets un avertissement « à revoir » ou écris à la personne.</p>
      </div>

      {dates.length > 0 && (
        <nav className="flex gap-2 overflow-x-auto pb-1" aria-label="Journées">
          {dates.map((d) => (
            <Link
              key={d}
              href={`/partage/tenues/${token}?date=${d}`}
              aria-current={d === date ? "page" : undefined}
              className={cn(
                "shrink-0 rounded-xl border px-3 py-1.5 text-xs font-semibold",
                d === date ? "border-coral bg-coral/15 text-coral" : "border-border-strong hover:border-text"
              )}
            >
              {formatDateShort(d)}
            </Link>
          ))}
        </nav>
      )}

      {images.length > 0 && (
        <Card className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold">Moodboard</h2>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-8">
            {images.map((m, i) => (
              <div key={m.id} className="relative aspect-square overflow-hidden rounded-lg border border-border bg-ink-raised-2">
                {m.url && <ZoomableImage src={m.url} alt={`Moodboard ${i + 1}`} gallery={galerie} index={i} sizes="160px" />}
              </div>
            ))}
          </div>
        </Card>
      )}

      <SuiviTenuesCostume token={token} demandes={demandes} />
    </div>
  );
}
