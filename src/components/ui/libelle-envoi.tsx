import { useEffect, useRef, useState, type ReactNode } from "react";
import { lancerLettre } from "@/components/ui/effets";

// Libellé d'un bouton d'envoi : son texte habituel, puis « Envoi… » (points qui respirent), puis « ✓ Envoyé » avec une
// coche qui se dessine. Le retour reste sur le bouton cliqué (pas de bandeau flottant) et le texte dit toujours l'état.
export function LibelleEnvoi({
  etat,
  children,
  enCours = "Envoi",
  envoye = "Envoyé",
  avion,
}: {
  etat: "pret" | "envoi" | "envoye";
  children: ReactNode;
  enCours?: string;
  envoye?: string;
  // Au moment où le message part : la feuille du message se plie et devient l'avion (le champ marqué `data-lettre`
  // dans la fenêtre de ce bouton) ; sans champ à l'écran, l'avion en papier quitte le bouton : par défaut, seulement quand le libellé parle
  // d'un envoi (« Envoyé », « Mail envoyé »), pas pour « Copié » ni « Enregistré ».
  avion?: boolean;
}) {
  const libelle = useRef<HTMLSpanElement>(null);
  const precedent = useRef(etat);
  const vole = avion ?? /envoy/i.test(envoye);
  useEffect(() => {
    if (etat === "envoye" && precedent.current !== "envoye" && vole) lancerLettre(libelle.current);
    precedent.current = etat;
  }, [etat, vole]);
  if (etat === "envoi") {
    return (
      <span className="inline-flex items-center" role="status">
        {enCours}
        <span className="points-envoi" aria-hidden="true">
          <span>.</span>
          <span>.</span>
          <span>.</span>
        </span>
      </span>
    );
  }
  if (etat === "envoye") {
    return (
      <span ref={libelle} className="envoye-pop items-center gap-1.5" role="status">
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" className="shrink-0">
          <path className="coche-trace" d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {envoye}
      </span>
    );
  }
  return <>{children}</>;
}

// État du bouton « Enregistrer » d'un formulaire (useActionState) : « Enregistrement… » pendant l'envoi, puis
// « ✓ Enregistré » tant qu'on n'a rien retouché ; dès qu'on modifie un champ, le bouton redevient « Enregistrer ».
// À brancher avec onInput={surModification} sur le <form>.
export function useEtatEnregistrement(state: { success?: unknown } | null | undefined, pending: boolean) {
  const [modifieApres, setModifieApres] = useState<unknown>(null);
  const etat: "pret" | "envoi" | "envoye" = pending ? "envoi" : state?.success && modifieApres !== state ? "envoye" : "pret";
  return { etat, surModification: () => setModifieApres(state) };
}
