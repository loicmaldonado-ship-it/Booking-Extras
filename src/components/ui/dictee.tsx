"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ComponentProps } from "react";
import { cn } from "@/lib/cn";
import { Textarea } from "@/components/ui/field";
import { ajouterDictee, messageErreurDictee } from "@/lib/dictee/dictee-regles";

// Notes dictées (30/12/2026) : un bouton « 🎤 Dicter » à côté des champs de notes. Tu parles, le texte s'écrit à la
// suite de ce qui est déjà là. C'est la reconnaissance vocale du navigateur (Chrome, Safari, Edge) : là où elle
// n'existe pas (Firefox), le bouton ne s'affiche pas — rien à installer, aucune bibliothèque ajoutée.
type Reconnaissance = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};
type Fabrique = new () => Reconnaissance;

function fabrique(): Fabrique | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: Fabrique; webkitSpeechRecognition?: Fabrique };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const sansAbonnement = () => () => {};
// Faux côté serveur et au premier rendu, vrai ensuite si le navigateur sait dicter : pas d'écart à l'hydratation.
export function useDicteePossible() {
  return useSyncExternalStore(
    sansAbonnement,
    () => fabrique() !== null,
    () => false
  );
}

export function BoutonDictee({
  onTexte,
  onFin,
  disabled,
  className,
}: {
  // Une phrase reconnue (appelé une fois par phrase terminée).
  onTexte: (texte: string) => void;
  // La dictée s'est arrêtée (bouton, silence ou erreur) : le bon moment pour enregistrer.
  onFin?: () => void;
  disabled?: boolean;
  className?: string;
}) {
  const possible = useDicteePossible();
  const [ecoute, setEcoute] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const reco = useRef<Reconnaissance | null>(null);
  // Toujours les dernières fonctions du parent, sans relancer la dictée à chaque rendu.
  const rappels = useRef({ onTexte, onFin });
  useEffect(() => {
    rappels.current = { onTexte, onFin };
  });
  // En quittant l'écran, on coupe le micro.
  useEffect(() => () => reco.current?.abort(), []);

  if (!possible) return null;

  function basculer() {
    if (ecoute) {
      reco.current?.stop();
      return;
    }
    const Fab = fabrique();
    if (!Fab) return;
    const r = new Fab();
    r.lang = "fr-FR";
    r.continuous = true;
    r.interimResults = false;
    r.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal && res[0]) rappels.current.onTexte(res[0].transcript);
      }
    };
    r.onerror = (e) => setErreur(messageErreurDictee(e.error));
    r.onend = () => {
      setEcoute(false);
      reco.current = null;
      rappels.current.onFin?.();
    };
    setErreur(null);
    try {
      r.start();
      reco.current = r;
      setEcoute(true);
    } catch {
      setErreur(messageErreurDictee("inconnu"));
    }
  }

  return (
    <span data-ecoute={ecoute} className={cn("bouton-dictee flex flex-wrap items-center gap-x-2 gap-y-0.5", className)}>
      <button
        type="button"
        onClick={basculer}
        disabled={disabled}
        title={ecoute ? "Arrêter la dictée" : "Dicter : parle, le texte s'écrit à la suite"}
        className="rounded-full border border-border-strong bg-ink px-2.5 py-1 text-xs font-semibold text-text hover:border-text disabled:opacity-60"
      >
        {ecoute ? "⏹ Arrêter la dictée" : "🎤 Dicter"}
      </button>
      {ecoute && (
        <span role="status" className="text-xs font-semibold text-text">
          J&apos;écoute… parle.
        </span>
      )}
      {erreur && (
        <span role="alert" className="text-xs text-danger">
          {erreur}
        </span>
      )}
    </span>
  );
}

// Dans les petites cartes (Bookings, Casting), le bouton n'apparaît que quand on est dans le champ de notes — ou tant
// que la dictée tourne : sinon une journée de 40 personnes afficherait 40 micros.
export const ZONE_DICTEE_DISCRETE = "group/dictee";
export const BOUTON_DICTEE_DISCRET = "hidden group-focus-within/dictee:flex data-[ecoute=true]:flex";

// Champ de texte d'un formulaire (non piloté par React) avec son bouton « 🎤 Dicter » toujours visible dessous.
export function TextareaDictee({ className, ...props }: ComponentProps<"textarea">) {
  const champ = useRef<HTMLTextAreaElement>(null);
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <Textarea ref={champ} {...props} />
      <BoutonDictee
        disabled={props.disabled}
        onTexte={(t) => {
          if (champ.current) champ.current.value = ajouterDictee(champ.current.value, t);
        }}
      />
    </div>
  );
}
