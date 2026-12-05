import { cn } from "@/lib/cn";
import { formatKm } from "@/lib/geo/distance";

// Alerte « loin du décor » (annonce avec ciblage par lieu) : la personne habite au-delà du rayon choisi.
export function AlerteDistanceBadge({
  alerte,
  className,
}: {
  alerte: { km: number; rayonKm: number } | null | undefined;
  className?: string;
}) {
  if (!alerte) return null;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border border-danger/50 bg-danger/10 px-2 py-0.5 text-[11px] font-semibold text-danger",
        className
      )}
      title={`Habite à ${formatKm(alerte.km)} du décor (rayon choisi pour l'annonce : ${formatKm(alerte.rayonKm)})`}
    >
      ⚠ à {formatKm(alerte.km)} du décor
    </span>
  );
}
