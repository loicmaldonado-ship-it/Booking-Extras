"use client";

import { useEffect, useRef, type ReactNode } from "react";

// Un <details> qui se referme aussi quand on clique à côté ou qu'on appuie sur Échap (sans cela, il faut recliquer sur
// son bouton). Les fenêtres ouvertes depuis le menu (modales) ne le referment pas.
export function MenuDeroulant({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    function fermer() {
      if (ref.current?.open) ref.current.open = false;
    }
    function dehors(e: PointerEvent) {
      const cible = e.target as Node | null;
      if (!ref.current?.open || !cible || ref.current.contains(cible)) return;
      if (cible instanceof Element && cible.closest('[role="dialog"]')) return;
      fermer();
    }
    function touche(e: KeyboardEvent) {
      if (e.key !== "Escape" || !ref.current?.open) return;
      // Une fenêtre ouverte par-dessus garde la main sur Échap.
      if (document.querySelector('[role="dialog"]')) return;
      fermer();
    }
    document.addEventListener("pointerdown", dehors);
    document.addEventListener("keydown", touche);
    return () => {
      document.removeEventListener("pointerdown", dehors);
      document.removeEventListener("keydown", touche);
    };
  }, []);

  return (
    <details ref={ref} className={className}>
      {children}
    </details>
  );
}
