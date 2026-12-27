"use client";

import { useCallback, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Modale } from "@/components/ui/modale";

// Sécurité avant toute suppression (demande de Loïc, 15/12/2026, après un rôle supprimé d'un seul clic) : aucun
// bouton du site ne supprime sans passer par cette fenêtre. « Annuler » est le choix par défaut (touche Entrée,
// Échap, clic à côté) ; il faut cliquer « Oui, supprimer » pour que la suppression parte.
type BlocEfface = HTMLElement | string | null | undefined;

export type DemandeConfirmation = {
  // La question, avec ce qui va disparaître : « Supprimer cette photo ? »
  titre: string;
  // Ce que la suppression emporte, quand ce n'est pas évident.
  detail?: ReactNode;
  // Libellé du bouton qui confirme (« Oui, supprimer » par défaut ; « Oui, retirer », « Oui, désactiver le lien »…).
  bouton?: string;
  // Rien n'est effacé pour de bon (retirer d'une liste, désactiver un lien) : pas de « ne peut pas être annulée ».
  reversible?: boolean;
  // Le bloc qui va disparaître (carte, photo) : l'élément lui-même ou son « id ». Il s'efface dès le « oui », sans
  // attendre le serveur, et revient si rien n'a été supprimé. Toujours désigné par l'appelant, jamais deviné.
  // Plusieurs blocs d'un coup (retrait groupé) : un tableau.
  efface?: BlocEfface | BlocEfface[];
};

// Étiquette (15/12/2026, idée de Loïc) : un regard en coin, détouré, posé à côté de la question. Écrans de l'équipe
// seulement : les écrans des profils et les liens publics passent { etiquette: false }.
// 27/12/2026 : plusieurs étiquettes qui tournent (photos données par Loïc), une au hasard à chaque ouverture.
const ETIQUETTES = [
  { src: "/etiquettes/es-tu-sur.webp", largeur: 280, hauteur: 312 },
  { src: "/etiquettes/es-tu-sur-2.webp", largeur: 280, hauteur: 370 },
  { src: "/etiquettes/es-tu-sur-3.webp", largeur: 280, hauteur: 386 },
  { src: "/etiquettes/es-tu-sur-4.webp", largeur: 280, hauteur: 346 },
  // Deux personnes côte à côte : affichée plus large, sinon les visages sont minuscules.
  { src: "/etiquettes/es-tu-sur-5.webp", largeur: 280, hauteur: 208, large: true },
];

// Elles tournent comme un jeu de cartes : on les mélange, on les montre toutes une fois, puis on remélange — chacune
// revient aussi souvent que les autres, et jamais la même deux fois de suite, d'une fenêtre à l'autre du site.
let paquet: number[] = [];
let derniereEtiquette = -1;
function etiquetteSuivante(): number {
  if (paquet.length === 0) {
    paquet = ETIQUETTES.map((_, i) => i);
    for (let i = paquet.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [paquet[i], paquet[j]] = [paquet[j], paquet[i]];
    }
    // La prochaine tirée est la dernière du paquet : si c'est celle qu'on vient de voir, on la glisse au fond.
    if (paquet[paquet.length - 1] === derniereEtiquette) paquet.unshift(paquet.pop()!);
  }
  derniereEtiquette = paquet.pop()!;
  return derniereEtiquette;
}

export function useConfirmation({ etiquette = true }: { etiquette?: boolean } = {}) {
  const [demande, setDemande] = useState<DemandeConfirmation | null>(null);
  const [image, setImage] = useState(0);
  const resoudre = useRef<((ok: boolean) => void) | null>(null);
  // Bloc désigné par la demande (« efface ») : il s'efface dès le « oui » (animations, cinquième série).
  const parts = useRef<HTMLElement[]>([]);

  const confirmer = useCallback(
    (d: DemandeConfirmation) =>
      new Promise<boolean>((res) => {
        resoudre.current?.(false);
        resoudre.current = res;
        parts.current = [d.efface]
          .flat()
          .map((b) => (typeof b === "string" ? document.getElementById(b) : b))
          .filter((b): b is HTMLElement => !!b);
        if (etiquette) setImage(etiquetteSuivante());
        setDemande(d);
      }),
    [etiquette]
  );

  function repondre(ok: boolean) {
    const blocs = parts.current;
    parts.current = [];
    if (ok) {
      for (const bloc of blocs) {
        bloc.classList.add("part-en-suppression");
        // Si la suppression n'a pas eu lieu (erreur, refus du serveur), le bloc est toujours là : il revient.
        window.setTimeout(() => bloc.classList.remove("part-en-suppression"), 6000);
      }
    }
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
      <div className="flex items-end gap-4">
        {etiquette && (
          // eslint-disable-next-line @next/next/no-img-element -- petite image fixe du site, pas une photo de profil
          <img
            src={ETIQUETTES[image].src}
            width={ETIQUETTES[image].largeur}
            height={ETIQUETTES[image].hauteur}
            alt=""
            draggable={false}
            className={`etiquette-confirmation h-auto shrink-0 select-none ${"large" in ETIQUETTES[image] ? "w-36 sm:w-52" : "w-28 sm:w-36"}`}
          />
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          {demande.detail && <div className="text-sm text-text-muted">{demande.detail}</div>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="ghost" autoFocus onClick={() => repondre(false)}>
              Annuler
            </Button>
            <Button type="button" variant="danger" onClick={() => repondre(true)}>
              {demande.bouton ?? "Oui, supprimer"}
            </Button>
          </div>
        </div>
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
