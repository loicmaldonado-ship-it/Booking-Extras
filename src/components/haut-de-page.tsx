"use client";

import { useEffect, useState } from "react";

// Au-delà de deux écrans de défilement environ.
const SEUIL_PX = 1400;

// « ↑ Haut de page » (30/12/2026) : sur les longues listes (Base Profils, Candidatures, grosse journée), un bouton
// fixe en bas à gauche — le coin laissé libre par « 💬 Équipe » et la fenêtre d'activité — qui n'apparaît qu'après
// avoir beaucoup défilé. Jamais à l'impression.
export function HautDePage() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const voir = () => setVisible(window.scrollY > SEUIL_PX);
    voir();
    window.addEventListener("scroll", voir, { passive: true });
    return () => window.removeEventListener("scroll", voir);
  }, []);
  if (!visible) return null;
  return (
    <button
      type="button"
      onClick={() =>
        window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })
      }
      className="print:hidden fixed bottom-4 left-4 z-30 rounded-full border-2 border-border-strong bg-ink px-4 py-2.5 text-sm font-semibold text-text shadow-lg transition-colors hover:border-text"
    >
      ↑ Haut de page
    </button>
  );
}
