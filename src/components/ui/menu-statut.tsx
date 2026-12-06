"use client";

import { MenuChoix, type OptionMenu } from "@/components/ui/menu-choix";

// Menu de statut (Casting, Bookings, Essayages, Présentiel) : le menu déroulant du site (voir menu-choix.tsx),
// avec le bouton coloré comme le statut en cours. Chaque statut garde sa pastille de couleur, tout en majuscules et de
// la même forme ; le statut en cours est marqué d'un ✓ (jamais la couleur seule — Mathieu est daltonien).
export function MenuStatut<V extends string>({
  value,
  options,
  tone,
  onChange,
  disabled = false,
  className,
  label = "Statut",
}: {
  value: V;
  options: OptionMenu<V>[];
  tone?: string;
  onChange: (value: V) => void;
  disabled?: boolean;
  className?: string;
  label?: string;
}) {
  const courant = options.find((o) => o.value === value);
  return (
    <MenuChoix
      value={value}
      options={options.map((o) => ({ ...o, tone: o.tone ?? "default" }))}
      onChange={onChange}
      disabled={disabled}
      label={label}
      tonBouton={tone ?? courant?.tone ?? "default"}
      className={["w-full", className].filter(Boolean).join(" ")}
    />
  );
}
