"use client";

import { useCallback, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Modale } from "@/components/ui/modale";

// Sécurité avant toute suppression (demande de Loïc, 15/12/2026, après un rôle supprimé d'un seul clic) : aucun
// bouton du site ne supprime sans passer par cette fenêtre. « Annuler » est le choix par défaut (touche Entrée,
// Échap, clic à côté) ; il faut cliquer « Oui, supprimer » pour que la suppression parte.
export type DemandeConfirmation = {
  // La question, avec ce qui va disparaître : « Supprimer cette photo ? »
  titre: string;
  // Ce que la suppression emporte, quand ce n'est pas évident.
  detail?: ReactNode;
  // Libellé du bouton qui confirme (« Oui, supprimer » par défaut ; « Oui, retirer », « Oui, désactiver le lien »…).
  bouton?: string;
  // Rien n'est effacé pour de bon (retirer d'une liste, désactiver un lien) : pas de « ne peut pas être annulée ».
  reversible?: boolean;
};

export function useConfirmation() {
  const [demande, setDemande] = useState<DemandeConfirmation | null>(null);
  const resoudre = useRef<((ok: boolean) => void) | null>(null);

  const confirmer = useCallback(
    (d: DemandeConfirmation) =>
      new Promise<boolean>((res) => {
        resoudre.current?.(false);
        resoudre.current = res;
        setDemande(d);
      }),
    []
  );

  function repondre(ok: boolean) {
    resoudre.current?.(ok);
    resoudre.current = null;
    setDemande(null);
  }

  const fenetre = demande ? (
    <Modale
      titre={demande.titre}
      sousTitre={demande.reversible ? "Es-tu sûr·e ?" : "Es-tu sûr·e ? Une suppression ne peut pas être annulée."}
      onClose={() => repondre(false)}
      superposee
    >
      {demande.detail && <div className="text-sm text-text-muted">{demande.detail}</div>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="ghost" autoFocus onClick={() => repondre(false)}>
          Annuler
        </Button>
        <Button type="button" variant="danger" onClick={() => repondre(true)}>
          {demande.bouton ?? "Oui, supprimer"}
        </Button>
      </div>
    </Modale>
  ) : null;

  return { confirmer, fenetre };
}

// Pour un bouton d'envoi de formulaire (action serveur) : la fenêtre s'ouvre d'abord, le formulaire ne part qu'après
// « Oui, supprimer ».
export function BoutonEnvoiConfirme({
  demande,
  children,
  ...props
}: { demande: DemandeConfirmation } & Omit<React.ComponentProps<typeof Button>, "type" | "onClick">) {
  const { confirmer, fenetre } = useConfirmation();
  return (
    <>
      <Button
        {...props}
        type="submit"
        onClick={async (e) => {
          const formulaire = e.currentTarget.form;
          e.preventDefault();
          if (formulaire && (await confirmer(demande))) formulaire.requestSubmit();
        }}
      >
        {children}
      </Button>
      {fenetre}
    </>
  );
}
