// Envoi groupé en cours : une barre fine qui se remplit, avec le compte écrit (« 12 / 40 envoyés »).
export function BarreProgression({ fait, total, libelle = "envoyé" }: { fait: number; total: number; libelle?: string }) {
  if (total <= 1) return null;
  const pct = Math.round((Math.min(fait, total) / total) * 100);
  return (
    <div className="flex flex-col gap-1" role="status" aria-live="polite">
      <div
        className="barre-progression h-2 w-full overflow-hidden rounded-full border border-border-strong bg-ink"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={fait}
      >
        <span className="bg-coral" style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs font-medium tabular-nums">
        {fait} / {total} {libelle}
        {fait > 1 ? "s" : ""}
      </span>
    </div>
  );
}
