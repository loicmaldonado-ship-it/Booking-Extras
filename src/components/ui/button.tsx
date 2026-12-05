import { cn } from "@/lib/cn";
import Link from "next/link";
import type { ComponentProps } from "react";

const base =
  "inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-colors disabled:opacity-40 disabled:pointer-events-none";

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
  primary: "bg-coral text-ink shadow-sm hover:bg-coral-hover",
  secondary: "bg-ink text-coral border-2 border-text shadow-sm hover:bg-coral/10",
  ghost: "bg-ink/70 text-text border border-border-strong hover:border-text",
  // Même bouton cerclé, pour retirer / supprimer / révoquer.
  ghostDanger: "bg-ink/70 text-danger border border-border-strong hover:border-danger",
  turquoise: "bg-turquoise text-ink shadow-sm hover:brightness-110",
  danger: "bg-danger text-ink shadow-sm hover:brightness-110",
};

type Variant = keyof typeof variants;

export function Button({
  className,
  variant = "primary",
  taille = "normal",
  ...props
}: ComponentProps<"button"> & { variant?: Variant; taille?: Taille }) {
  return (
    <button className={cn(base, tailles[taille], variants[variant], className)} {...props} />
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
  ...props
}: ComponentProps<"a"> & { variant?: Variant; taille?: Taille }) {
  return <a className={cn(base, tailles[taille], variants[variant], className)} {...props} />;
}
