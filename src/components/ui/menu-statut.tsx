"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";
import { TONE_CLASSES } from "@/components/ui/status-select";

// Couleur du statut seule, sans graisse : dans le menu tout est dans la même typo (demande de Loïc, 06/12/2026).
function couleur(tone: string | undefined) {
  return (TONE_CLASSES[tone ?? "default"] ?? TONE_CLASSES.default).replace(/\bfont-\w+\b/g, "").trim();
}

type Option<V extends string> = { value: V; label: string; tone?: string };

// Menu de statut au style du site, partout où un statut se change (Casting, Bookings, Essayages, Présentiel), au lieu
// du menu natif du Mac, petit et gris. Chaque statut garde sa pastille de couleur, et le statut en cours est marqué
// d'un ✓ (jamais la couleur seule — Mathieu est daltonien). La liste s'ouvre par-dessus la page (portail), pour ne
// pas être coupée dans un tableau qui défile.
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
  options: Option<V>[];
  tone?: string;
  onChange: (value: V) => void;
  disabled?: boolean;
  className?: string;
  label?: string;
}) {
  const [ouvert, setOuvert] = useState(false);
  const [position, setPosition] = useState<{ left: number; top?: number; bottom?: number; width: number; maxHeight: number } | null>(null);
  const bouton = useRef<HTMLButtonElement>(null);
  const liste = useRef<HTMLDivElement>(null);
  const listeId = useId();
  const courant = options.find((o) => o.value === value);
  const toneCourant = tone ?? courant?.tone;

  // Sous le bouton s'il y a la place, sinon au-dessus.
  useLayoutEffect(() => {
    if (!ouvert || !bouton.current) return;
    const r = bouton.current.getBoundingClientRect();
    const width = Math.max(r.width, 224);
    const left = Math.min(r.left, window.innerWidth - width - 8);
    const dessous = window.innerHeight - r.bottom - 12;
    const dessus = r.top - 12;
    if (dessous >= 320 || dessous >= dessus) setPosition({ left, top: r.bottom + 4, width, maxHeight: dessous });
    else setPosition({ left, bottom: window.innerHeight - r.top + 4, width, maxHeight: dessus });
  }, [ouvert]);

  useEffect(() => {
    if (!ouvert) return;
    function fermer() {
      setOuvert(false);
    }
    function dehors(e: PointerEvent) {
      const cible = e.target as Node;
      if (bouton.current?.contains(cible) || liste.current?.contains(cible)) return;
      fermer();
    }
    function touche(e: KeyboardEvent) {
      if (e.key === "Escape") {
        fermer();
        bouton.current?.focus();
      }
    }
    // La liste est posée à l'écran : si la page défile, on la referme plutôt que de la laisser flotter ailleurs.
    function defilement(e: Event) {
      if (liste.current && e.target instanceof Node && liste.current.contains(e.target)) return;
      fermer();
    }
    document.addEventListener("pointerdown", dehors);
    document.addEventListener("keydown", touche);
    window.addEventListener("scroll", defilement, true);
    window.addEventListener("resize", fermer);
    return () => {
      document.removeEventListener("pointerdown", dehors);
      document.removeEventListener("keydown", touche);
      window.removeEventListener("scroll", defilement, true);
      window.removeEventListener("resize", fermer);
    };
  }, [ouvert]);

  // Le statut en cours reçoit le focus à l'ouverture, pour enchaîner au clavier (↑ ↓, Entrée).
  useEffect(() => {
    if (ouvert && position) liste.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus();
  }, [ouvert, position]);

  return (
    <>
      <button
        ref={bouton}
        type="button"
        disabled={disabled}
        onClick={() => setOuvert((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={ouvert}
        aria-controls={ouvert ? listeId : undefined}
        aria-label={`${label} : ${courant?.label ?? value}`}
        className={cn(
          "flex w-full items-center justify-between gap-2 rounded-full border-2 border-text/15 px-3.5 py-1.5 text-left text-sm font-medium",
          "disabled:cursor-not-allowed disabled:opacity-60",
          couleur(toneCourant),
          className
        )}
      >
        <span className="truncate">{courant?.label ?? value}</span>
        <span aria-hidden className="text-xs">{ouvert ? "▴" : "▾"}</span>
      </button>
      {ouvert &&
        position &&
        createPortal(
          <div
            ref={liste}
            id={listeId}
            role="listbox"
            aria-label={label}
            style={{
              left: position.left,
              top: position.top,
              bottom: position.bottom,
              width: position.width,
              maxHeight: position.maxHeight,
            }}
            className="fixed z-[200] flex flex-col gap-1 overflow-y-auto rounded-xl border-2 border-text bg-white p-1.5 font-sans shadow-xl"
            onKeyDown={(e) => {
              if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
              e.preventDefault();
              const boutons = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>("button"));
              const i = boutons.indexOf(document.activeElement as HTMLButtonElement);
              boutons[(i + (e.key === "ArrowDown" ? 1 : boutons.length - 1)) % boutons.length]?.focus();
            }}
          >
            {options.map((o) => {
              const actif = o.value === value;
              return (
                <button
                  key={o.value}
                  type="button"
                  role="option"
                  aria-selected={actif}
                  onClick={() => {
                    setOuvert(false);
                    bouton.current?.focus();
                    if (!actif) onChange(o.value);
                  }}
                  className={cn(
                    "flex items-center gap-2 rounded-lg px-2 py-1.5 text-left outline-none hover:bg-ink-raised-2 focus-visible:bg-ink-raised-2",
                    actif && "bg-ink-raised-2"
                  )}
                >
                  <span aria-hidden className="w-4 shrink-0 text-center text-sm font-bold text-text">
                    {actif ? "✓" : ""}
                  </span>
                  <span className={cn("rounded-full px-3 py-1 text-sm font-medium", couleur(o.tone))}>{o.label}</span>
                </button>
              );
            })}
          </div>,
          document.body
        )}
    </>
  );
}
