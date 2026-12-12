import Link from "@/components/ui/lien";
import { Card } from "@/components/ui/card";
import { ZoomableImage } from "@/components/ui/zoomable-image";
import { SuiviTenuesCostume } from "@/components/tenues/suivi-tenues-costume";
import { createAdminClient } from "@/lib/supabase/admin";
import { cn } from "@/lib/cn";
import { formatDateShort } from "@/lib/format-date";
import { demandesDuProjet, moodboard } from "@/lib/tenues/data";
import { getDocOptions } from "@/lib/partage/data";

// Propositions de tenues d'un projet, journée par journée, pour l'équipe costume. Même contenu sur la page du lien
// des propositions de tenues et dans l'onglet « Propositions de tenues » du lien costume. `adresse` : où mène le
// choix d'une journée (chaque page garde sa propre adresse).
export async function ContenuTenuesCostume({
  token,
  projet,
  demandee,
  adresse,
}: {
  token: string;
  projet: { id: string };
  demandee?: string;
  adresse: (date: string) => string;
}) {
  // Téléphone et email des personnes : seulement si le lien est réglé pour les montrer.
  const { contacts } = await getDocOptions({ token, type: "tenues" });
  // Journées où des demandes existent ; par défaut la prochaine (ou la dernière si tout est passé).
  const { data: lignes } = await createAdminClient().from("tenue_demandes").select("date").eq("projet_id", projet.id).order("date");
  const dates = Array.from(new Set((lignes ?? []).map((l) => l.date as string)));
  const aujourdhui = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
  const date = demandee && dates.includes(demandee) ? demandee : dates.find((d) => d >= aujourdhui) ?? dates[dates.length - 1] ?? null;

  const [demandes, images] = date ? await Promise.all([demandesDuProjet(projet.id, date, undefined, { contacts, confirmesSeulement: true }), moodboard(projet.id, date)]) : [[], []];
  const galerie = images.filter((i) => i.url).map((i) => ({ src: i.url!, alt: "Moodboard" }));

  return (
    <>
      {dates.length > 0 && (
        <nav className="flex gap-2 overflow-x-auto pb-1" aria-label="Journées">
          {dates.map((d) => (
            <Link
              key={d}
              href={adresse(d)}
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
    </>
  );
}
