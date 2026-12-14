"use client";

import { useEffect, useId, useRef, useState, type ComponentProps } from "react";
import { Field, Input } from "@/components/ui/field";
import { nomSansPrenom } from "@/lib/noms";

// Champ « Nom de famille » qui prévient quand le prénom y est répété (« Affoue Kouassi » dans le nom alors que le
// prénom est déjà « Affoue ») et propose de ne garder que le nom. Rien n'est bloqué : certains noms commencent
// vraiment par un prénom. Le prénom est lu dans le champ « prenom » du même formulaire.
export function SaisieNomFamille(props: Omit<ComponentProps<typeof Input>, "name">) {
  const ref = useRef<HTMLInputElement>(null);
  const [propose, setPropose] = useState<string | null>(null);

  useEffect(() => {
    const champ = ref.current;
    const form = champ?.form;
    if (!champ || !form) return;
    const verifier = () => {
      const prenom = form.elements.namedItem("prenom");
      setPropose(prenom instanceof HTMLInputElement ? nomSansPrenom(prenom.value, champ.value) : null);
    };
    verifier();
    // Écoute tout le formulaire : le remplissage automatique du téléphone remplit les deux champs d'un coup.
    form.addEventListener("input", verifier);
    form.addEventListener("change", verifier);
    return () => {
      form.removeEventListener("input", verifier);
      form.removeEventListener("change", verifier);
    };
  }, []);

  function garder() {
    const champ = ref.current;
    if (!champ || !propose) return;
    champ.value = propose;
    champ.dispatchEvent(new Event("input", { bubbles: true }));
    champ.focus();
  }

  return (
    <>
      <Input {...props} ref={ref} name="nom" />
      {propose && (
        <div role="status" className="mt-1.5 flex flex-col items-start gap-1.5 rounded-xl border border-border-strong bg-ink-raised-2 px-3 py-2 text-xs text-text">
          <span>
            ⚠ Le nom de famille commence ou finit par le prénom. Si le prénom a été mis deux fois, garde seulement «&nbsp;{propose}&nbsp;».
          </span>
          <button
            type="button"
            onClick={garder}
            className="rounded-full border border-border-strong bg-ink px-3 py-1 text-xs font-semibold hover:border-text"
          >
            Garder « {propose} »
          </button>
        </div>
      )}
    </>
  );
}

// Le même champ avec son libellé, pour les formulaires en <Field>.
export function ChampNomFamille({ required = true, ...props }: Omit<ComponentProps<typeof Input>, "name" | "id">) {
  const id = useId();
  return (
    <Field label="Nom de famille" required={required} htmlFor={id}>
      <SaisieNomFamille {...props} id={id} required={required} />
    </Field>
  );
}
