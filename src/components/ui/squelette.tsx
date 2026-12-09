import { cn } from "@/lib/cn";

// Pendant un chargement : des formes grises à la place du contenu attendu (avec un reflet qui passe), au lieu d'un
// simple « Chargement… ». Le texte reste là pour les lecteurs d'écran.
export function Squelette({
  forme = "lignes",
  n = 3,
  className,
}: {
  forme?: "lignes" | "photos" | "formulaire" | "fiche";
  n?: number;
  className?: string;
}) {
  const largeurs = ["92%", "78%", "85%", "64%", "88%", "70%"];
  return (
    <div role="status" aria-live="polite" className={cn("flex flex-col gap-3", className)}>
      {forme === "photos" ? (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {Array.from({ length: n }, (_, i) => (
            <div key={i} className="squelette aspect-[3/4] rounded-lg" />
          ))}
        </div>
      ) : forme === "fiche" ? (
        <div className="flex gap-4">
          <div className="squelette aspect-[3/4] w-40 shrink-0 rounded-xl" />
          <div className="flex flex-1 flex-col gap-3 pt-1">
            <div className="squelette h-6 w-1/2 rounded-md" />
            {Array.from({ length: n }, (_, i) => (
              <div key={i} className="squelette h-4 rounded" style={{ width: largeurs[i % largeurs.length] }} />
            ))}
          </div>
        </div>
      ) : forme === "formulaire" ? (
        Array.from({ length: n }, (_, i) => (
          <div key={i} className="flex flex-col gap-1.5">
            <div className="squelette h-3 w-28 rounded" />
            <div className="squelette h-10 w-full rounded-lg" />
          </div>
        ))
      ) : (
        Array.from({ length: n }, (_, i) => (
          <div key={i} className="squelette h-4 rounded" style={{ width: largeurs[i % largeurs.length] }} />
        ))
      )}
      <span className="sr-only">Chargement…</span>
    </div>
  );
}
