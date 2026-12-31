import { cn } from "@/lib/cn";
import { phraseHabitude, type Habitude } from "@/lib/candidatures/deja-venu-regles";
import { aujourdhuiIsoParis } from "@/lib/format-date";

export function HabitueBadge({ habitude, className }: { habitude: Habitude; className?: string }) {
  const phrase = phraseHabitude(habitude, aujourdhuiIsoParis());
  if (!phrase) return null;
  return (
    <span
      className={cn("w-fit rounded-xl border border-border-strong bg-ink px-2 py-0.5 text-[11px] font-semibold text-text", className)}
      title={`Journées confirmées déjà passées${habitude.tournages > 0 ? ` · confirmé·e sur ${habitude.tournages} tournage${habitude.tournages > 1 ? "s" : ""} en tout` : ""}`}
    >
      ✓ {phrase}
    </span>
  );
}
