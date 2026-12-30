import { cn } from "@/lib/cn";
import Link from "@/components/ui/lien";
import { avecFleche } from "@/components/ui/fleche";
import type { ComponentProps } from "react";

// « btn » : finition commune à tous les boutons (léger reflet, trait d'un pixel, ombre très courte ; le bouton ne bouge
// pas) — « Satin », choisie par Loïc le 28/12/2026 sur le site local ; définie dans globals.css (« Boutons « Satin » »).
const base =
  "btn inline-flex items-center justify-center gap-2 rounded-full font-semibold disabled:opacity-40 disabled:pointer-events-none";

// « petit » : pour les actions secondaires d'une ligne ou d'un en-tête (Changer de projet, Annuler, Modifier, ×…) —
// toujours un vrai bouton avec contour, jamais un simple texte (demande de Loïc, 05/12/2026).
const tailles = {
  normal: "text-sm px-5 py-2.5",
  petit: "text-xs px-3 py-1 gap-1",
  // Bouton rond d'un seul signe (✎, ×).
  icone: "text-xs h-6 w-6 p-0",
};
type Taille = keyof typeof tailles;

const variants = {
  // Boutons francs, visibles d'un coup d'œil : plein (action principale),
  // cerclé noir (secondaire), cerclé neutre (annuler / retour).
  // « btn-plein » : boutons de couleur pleine, avec un reflet en haut et un fin liseré sombre.
  primary: "btn-plein bg-coral text-ink hover:bg-coral-hover",
  secondary: "bg-ink text-coral border-2 border-text hover:bg-ink-raised",
  ghost: "bg-ink text-text border border-border-strong hover:border-text",
  // Même bouton cerclé, pour retirer / supprimer / révoquer.
  ghostDanger: "bg-ink text-danger border border-border-strong hover:border-danger",
  turquoise: "btn-plein bg-turquoise text-ink hover:brightness-110",
  danger: "btn-plein bg-danger text-ink hover:brightness-110",
};

type Variant = keyof typeof variants;

export function Button({
  className,
  variant = "primary",
  taille = "normal",
  children,
  ...props
}: ComponentProps<"button"> & { variant?: Variant; taille?: Taille }) {
  return (
    <button className={cn(base, tailles[taille], variants[variant], className)} {...props}>
      {avecFleche(children)}
    </button>
  );
}

export function ButtonLink({
  className,
  variant = "primary",
  taille = "normal",
  href,
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant; taille?: Taille }) {
  return (
    <Link href={href} className={cn(base, tailles[taille], variants[variant], className)} {...props} />
  );
}

// Plain <a> tag for real browser navigations (file downloads) — next/link's
// client-side routing can interfere with Content-Disposition: attachment.
export function AnchorButton({
  className,
  variant = "primary",
  taille = "normal",
  children,
  ...props
}: ComponentProps<"a"> & { variant?: Variant; taille?: Taille }) {
  return (
    <a className={cn(base, tailles[taille], variants[variant], className)} {...props}>
      {avecFleche(children)}
    </a>
  );
}
