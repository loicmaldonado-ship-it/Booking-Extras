"use client";

import { useState } from "react";
import { MenuChoix, type OptionMenu } from "@/components/ui/menu-choix";
import { retardDeVague } from "@/components/ui/effets";

// Changement en masse : la pastille attend son tour dans la vague (plus elle est bas et à droite, plus elle se pose
// tard), puis se pose d'un petit rebond au lieu de se remplir.
function poserDansLaVague(el: HTMLDivElement | null) {
  const retard = el ? retardDeVague(el) : null;
  if (!el || retard === null) return;
  el.style.animationDelay = `${retard}ms`;
  el.classList.replace("pastille-remplie", "statut-vague");
}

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
  // Statut qui change pendant qu'on regarde (CONFIRMÉ après une réponse…) : la pastille se remplit de gauche à droite.
  const [vu, setVu] = useState(value);
  const [changements, setChangements] = useState(0);
  if (value !== vu) {
    setVu(value);
    setChangements((n) => n + 1);
  }
  const menu = (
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
  return changements > 0 ? (
    <div key={changements} ref={poserDansLaVague} className="pastille-remplie w-full">
      {menu}
    </div>
  ) : (
    menu
  );
}
