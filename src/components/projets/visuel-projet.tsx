import Image from "@/components/ui/image";
import { cn } from "@/lib/cn";
import { fondProjet, initialesProjet, type ImageProjet } from "@/lib/projets/rangement";
import { classeTitreProjet } from "@/components/projets/polices-titre";

// Visuel d'un projet (carte de la page Projets, choix du projet, fiche projet) : son image, sinon le logo de la
// production montré en entier sur fond blanc, sinon ses initiales sur un fond de couleur. Remplit son parent, qui
// doit être « relative » et prendre la couleur de fondVisuelProjet().
export function fondVisuelProjet(nom: string, image: ImageProjet | null, couleur: string | null): string {
  return image?.cadrage === "logo" ? "#ffffff" : fondProjet(nom, couleur);
}

export function VisuelProjet({
  nom,
  image,
  sizes,
  initiales = "grand",
}: {
  nom: string;
  image: ImageProjet | null;
  sizes: string;
  initiales?: "grand" | "moyen";
}) {
  return (
    <>
      {image ? (
        <Image
          src={image.url}
          alt=""
          fill
          sizes={sizes}
          className={cn("image-carte", image.cadrage === "logo" ? "object-contain p-6" : "object-cover")}
        />
      ) : (
        <span className="flex h-full w-full items-center justify-center">
          <span className={cn("select-none text-white/90", classeTitreProjet(initiales))}>{initialesProjet(nom)}</span>
        </span>
      )}
      {image?.cadrage !== "logo" && (
        <span className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/45 to-transparent" aria-hidden />
      )}
    </>
  );
}

// Petite vignette carrée d'un projet (annonces et tournages du tableau de bord) : même image, sinon ses initiales.
export function VignetteProjet({
  nom,
  image,
  couleur,
  className,
}: {
  nom: string;
  image: ImageProjet | null;
  couleur: string | null;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn("relative block shrink-0 overflow-hidden rounded-xl border border-border", className)}
      style={{ backgroundColor: fondVisuelProjet(nom, image, couleur) }}
    >
      {image ? (
        <Image src={image.url} alt="" fill sizes="64px" className={cn("image-carte", image.cadrage === "logo" ? "object-contain p-1" : "object-cover")} />
      ) : (
        <span className="flex h-full w-full select-none items-center justify-center text-sm font-bold text-white/90">{initialesProjet(nom)}</span>
      )}
    </span>
  );
}
