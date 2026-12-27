"use client";

import { useEffect, useRef, type ComponentProps } from "react";

// Barre collante (« sticky top-0 ») qui sait quand elle est accrochée en haut de l'écran : elle porte alors
// « data-accrochee », et le style lui pose une ombre pour la détacher de ce qui défile dessous (sixième série).
export function BarreAccrochee(props: ComponentProps<"div">) {
  const barre = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = barre.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    // Zone d'observation rognée d'un pixel en haut : la barre n'y tient plus tout entière dès qu'elle touche le bord.
    const veille = new IntersectionObserver(
      ([e]) => el.toggleAttribute("data-accrochee", e.intersectionRatio < 1 && e.boundingClientRect.top <= (e.rootBounds?.top ?? 0) + 1),
      { threshold: [1], rootMargin: "-1px 0px 0px 0px" }
    );
    veille.observe(el);
    return () => veille.disconnect();
  }, []);
  return <div ref={barre} {...props} />;
}
