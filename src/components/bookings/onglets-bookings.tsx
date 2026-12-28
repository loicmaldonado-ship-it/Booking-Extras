import Link from "@/components/ui/lien";
import { cn } from "@/lib/cn";

// Onglets sous le bandeau du projet (demande de Loïc, 05/12/2026) : journées de tournage, essayages, réserve, liens de
// validation. Un onglet = un lien : chaque onglet ne charge que ses propres données. « Essayages » reste sa propre
// page (/essayages) pour garder les accès par section des assistant·es.

export const ONGLETS_BOOKINGS = ["journees", "essayages", "reserve", "validation"] as const;
export type OngletBookings = (typeof ONGLETS_BOOKINGS)[number];

// Onglet de /bookings demandé par l'adresse (?onglet=…) ; « essayages » n'en fait pas partie (page à part).
export function ongletBookings(valeur: string | undefined): Exclude<OngletBookings, "essayages"> {
  return valeur === "reserve" || valeur === "validation" ? valeur : "journees";
}

const ONGLETS: Record<OngletBookings, { libelle: string; href: string }> = {
  journees: { libelle: "🎬 Journées de tournage", href: "/bookings" },
  essayages: { libelle: "👗 Essayages", href: "/essayages" },
  reserve: { libelle: "🗄️ Réserve", href: "/bookings?onglet=reserve" },
  validation: { libelle: "✅ Liens de validation", href: "/bookings?onglet=validation" },
};

export function OngletsBookings({
  actif,
  compteurs,
  visibles = ONGLETS_BOOKINGS,
}: {
  actif: OngletBookings;
  compteurs: Partial<Record<OngletBookings, number>>;
  visibles?: readonly OngletBookings[];
}) {
  return (
    // Intercalaires posés sur un trait : l'onglet ouvert est plein (comme les journées dans une journée).
    <nav aria-label="Sections du projet" className="flex items-end gap-1 overflow-x-auto border-b-4 border-coral px-1">
      {visibles.map((o) => {
        const selectionne = actif === o;
        const n = compteurs[o];
        return (
          <Link
            key={o}
            href={ONGLETS[o].href}
            aria-current={selectionne ? "page" : undefined}
            data-cible-envol={o}
            data-nom-envol={ONGLETS[o].libelle}
            className={cn(
              "flex shrink-0 items-center gap-2 whitespace-nowrap rounded-t-xl border-2 border-b-0 px-5 text-base font-semibold transition-colors",
              selectionne
                ? "border-coral bg-coral py-3 text-ink"
                : "border-border bg-ink-raised-2 py-2.5 text-text-muted hover:border-coral hover:text-coral"
            )}
          >
            {ONGLETS[o].libelle}
            {n !== undefined && (
              <span
                className={cn(
                  "min-w-5 rounded-full px-1.5 py-0.5 text-center text-[11px] font-bold leading-none",
                  selectionne ? "bg-ink text-coral" : "bg-ink text-text"
                )}
              >
                {n}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
