import Image from "@/components/ui/image";
import { cn } from "@/lib/cn";

// Petit portrait rond à côté d'un nom (listes des cartes) ; sans photo, les initiales.
export function AvatarPortrait({ url, nom, className }: { url?: string | null; nom: string; className?: string }) {
  const initiales = nom
    .split(/\s+/)
    .map((m) => m.charAt(0))
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <div className={cn("relative h-11 w-11 shrink-0 overflow-hidden rounded-full border border-border-strong bg-ink-raised-2", className)}>
      {url ? (
        <Image src={url} alt="" fill sizes="44px" className="object-cover" />
      ) : (
        <span className="flex h-full w-full items-center justify-center text-xs font-semibold text-text-muted" aria-hidden>
          {initiales}
        </span>
      )}
    </div>
  );
}
