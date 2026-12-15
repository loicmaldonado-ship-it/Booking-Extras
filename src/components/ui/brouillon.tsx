"use client";

import { useConfirmation } from "@/components/ui/confirmation";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { Button } from "@/components/ui/button";

// Brouillon automatique d'un formulaire long : ce qui est tapé est gardé dans le navigateur (jamais envoyé nulle
// part). Si la page se ferme, plante ou si la session saute avant l'enregistrement, le formulaire propose de
// reprendre là où on s'était arrêté. Le brouillon disparaît dès que le formulaire est enregistré.

type Champ = { n: string; i: number; v: string | boolean };
type Stocke = { t: number; champs: Champ[]; extra?: unknown };

const PREFIXE = "brouillon:";
const DUREE_MAX_MS = 30 * 24 * 60 * 60 * 1000;
const IGNORES = new Set(["file", "password", "hidden", "submit", "button", "reset", "image"]);

type Controle = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

function controles(form: HTMLFormElement): { n: string; i: number; el: Controle }[] {
  const compte = new Map<string, number>();
  const liste: { n: string; i: number; el: Controle }[] = [];
  for (const el of Array.from(form.elements)) {
    if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement)) continue;
    if (!el.name) continue;
    if (el instanceof HTMLInputElement && IGNORES.has(el.type)) continue;
    const i = compte.get(el.name) ?? 0;
    compte.set(el.name, i + 1);
    liste.push({ n: el.name, i, el });
  }
  return liste;
}

function lire(form: HTMLFormElement): Champ[] {
  return controles(form).map(({ n, i, el }) => ({
    n,
    i,
    v: el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio") ? el.checked : el.value,
  }));
}

function ecrire(form: HTMLFormElement, champs: Champ[]) {
  const parCle = new Map(champs.map((c) => [`${c.n}#${c.i}`, c.v]));
  for (const { n, i, el } of controles(form)) {
    const v = parCle.get(`${n}#${i}`);
    if (v === undefined) continue;
    if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")) {
      el.checked = v === true;
      el.dispatchEvent(new Event("change", { bubbles: true }));
    } else if (typeof v === "string") {
      // Écriture par le setter natif : React (champs contrôlés) ne voit pas un simple « el.value = … ».
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, v);
      el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
    }
  }
}

export function useBrouillon<E>({
  cle,
  formRef,
  extra,
  surReprise,
}: {
  // Identifie le formulaire (ex. « role-<id> ») : un brouillon par formulaire.
  cle: string;
  formRef: RefObject<HTMLFormElement | null>;
  // Valeur de l'état hors champs (ex. liste de photos demandées) à garder avec le brouillon, et sa remise en place.
  extra?: E;
  surReprise?: (extra: E) => void;
}) {
  const stockage = PREFIXE + cle;
  const [propose, setPropose] = useState<number | null>(null);
  const base = useRef("");
  const extraRef = useRef<E | undefined>(extra);
  const repriseRef = useRef(surReprise);
  const planifierRef = useRef<() => void>(() => {});
  const extraDepart = useRef<string | null>(null);

  useEffect(() => {
    extraRef.current = extra;
    repriseRef.current = surReprise;
  });

  const photo = useCallback((form: HTMLFormElement) => JSON.stringify({ c: lire(form), x: extraRef.current ?? null }), []);

  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    base.current = photo(form);
    extraDepart.current = JSON.stringify(extraRef.current ?? null);
    let aInteragi = false;
    try {
      const brut = window.localStorage.getItem(stockage);
      if (brut) {
        const s = JSON.parse(brut) as Stocke;
        const identique = JSON.stringify({ c: s.champs, x: s.extra ?? null }) === base.current;
        if (Date.now() - s.t > DUREE_MAX_MS || identique) window.localStorage.removeItem(stockage);
        else queueMicrotask(() => setPropose(s.t));
      }
    } catch {
      // stockage indisponible (navigation privée…) : pas de brouillon, le formulaire marche comme avant
    }

    let minuterie: ReturnType<typeof setTimeout> | undefined;
    function sauver() {
      if (!form) return;
      try {
        if (photo(form) === base.current) {
          if (aInteragi) window.localStorage.removeItem(stockage);
          return;
        }
        const s: Stocke = { t: Date.now(), champs: lire(form), extra: extraRef.current ?? undefined };
        window.localStorage.setItem(stockage, JSON.stringify(s));
      } catch {
        // quota plein ou stockage bloqué : tant pis, pas de brouillon
      }
    }
    function planifier() {
      aInteragi = true;
      clearTimeout(minuterie);
      minuterie = setTimeout(sauver, 500);
    }
    planifierRef.current = planifier;
    form.addEventListener("input", planifier);
    form.addEventListener("change", planifier);
    return () => {
      clearTimeout(minuterie);
      form.removeEventListener("input", planifier);
      form.removeEventListener("change", planifier);
      planifierRef.current = () => {};
    };
  }, [stockage, formRef, photo]);

  // L'état hors champs (boutons « + Ajouter », « Retirer »…) ne passe pas par un événement du formulaire.
  const extraJson = JSON.stringify(extra ?? null);
  useEffect(() => {
    if (extraDepart.current !== null && extraJson !== extraDepart.current) planifierRef.current();
  }, [extraJson]);

  const reprendre = useCallback(() => {
    const form = formRef.current;
    if (!form) return;
    try {
      const brut = window.localStorage.getItem(stockage);
      if (!brut) return;
      const s = JSON.parse(brut) as Stocke;
      ecrire(form, s.champs);
      if (s.extra !== undefined) repriseRef.current?.(s.extra as E);
    } catch {
      // brouillon illisible : on le laisse de côté
    }
    setPropose(null);
  }, [formRef, stockage]);

  const effacer = useCallback(() => {
    try {
      window.localStorage.removeItem(stockage);
    } catch {
      // rien à effacer
    }
    setPropose(null);
  }, [stockage]);

  // À appeler quand le formulaire vient d'être enregistré : les valeurs affichées deviennent la nouvelle référence.
  const marquerEnregistre = useCallback(() => {
    const form = formRef.current;
    if (form) base.current = photo(form);
    effacer();
  }, [formRef, photo, effacer]);

  return { propose, reprendre, effacer, marquerEnregistre };
}

export function BandeauBrouillon({
  propose,
  onReprendre,
  onEffacer,
}: {
  propose: number | null;
  onReprendre: () => void;
  onEffacer: () => void;
}) {
  const { confirmer, fenetre } = useConfirmation();
  if (propose === null) return null;
  const quand = new Date(propose).toLocaleString("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-strong bg-ink-raised p-3 text-sm">
      <p>
        <strong>Brouillon non enregistré</strong> du {quand} : tu peux reprendre ce que tu avais écrit.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={onReprendre}>
          Reprendre mon brouillon
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={async () => {
            if (await confirmer({ titre: "Supprimer ce brouillon ?", detail: "Ce que tu avais écrit sans l'enregistrer sera perdu." })) onEffacer();
          }}
        >
          Supprimer le brouillon
        </Button>
        {fenetre}
      </div>
    </div>
  );
}
