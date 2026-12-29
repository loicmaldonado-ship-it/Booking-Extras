"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Modale } from "@/components/ui/modale";
import { deleteCastingRole } from "@/lib/casting/actions";
import { nomDeRoleConfirme, suppressionDemandeLeNom } from "@/lib/casting/suppression-role";

// Suppression d'un rôle : jamais d'un seul clic (15/12/2026 — avant, le bouton supprimait tout de suite, sans rien
// demander). Rôle vide : une confirmation. Rôle avec des profils : la fenêtre dit ce qui sera perdu et il faut écrire
// le nom du rôle ; le serveur vérifie la même chose.
export function SupprimerRole({
  roleId,
  nom,
  profils,
  selftapes,
  disabled = false,
}: {
  roleId: string;
  nom: string;
  profils: number; // profils dans le rôle, d'après l'écran
  selftapes: number; // dont selftapes déjà envoyées
  disabled?: boolean;
}) {
  const [ouvert, setOuvert] = useState(false);
  const [saisi, setSaisi] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  // Ce que le serveur a trouvé, s'il a refusé (écran dépassé, passages en présentiel que la carte ne compte pas).
  const [trouve, setTrouve] = useState<{ profils: number; presentiel: number } | null>(null);
  const [pending, startTransition] = useTransition();

  const nbProfils = trouve?.profils ?? profils;
  const nbPresentiel = trouve?.presentiel ?? 0;
  const demandeLeNom = suppressionDemandeLeNom(nbProfils, nbPresentiel);
  const pret = !demandeLeNom || nomDeRoleConfirme(saisi, nom);

  function fermer() {
    setOuvert(false);
    setSaisi("");
    setErreur(null);
    setTrouve(null);
  }

  function supprimer() {
    if (!pret) return;
    setErreur(null);
    // Le rôle s'efface tout de suite ; il revient si le serveur refuse (nom à retaper, erreur).
    const bloc = document.getElementById(`role-ouvert-${roleId}`) ?? document.getElementById(`role-carte-${roleId}`);
    bloc?.classList.add("part-en-suppression");
    startTransition(async () => {
      const res = await deleteCastingRole(roleId, demandeLeNom ? saisi : undefined);
      if (res?.confirmation) setTrouve(res.confirmation);
      if (res?.error || res?.confirmation) bloc?.classList.remove("part-en-suppression");
      if (res?.error) setErreur(res.error);
      else fermer();
    });
  }

  return (
    <>
      <Button type="button" variant="ghost" disabled={disabled || pending} onClick={() => setOuvert(true)}>
        Supprimer le rôle
      </Button>
      {ouvert && (
        <Modale titre={`Supprimer le rôle « ${nom} » ?`} sousTitre="Il part dans la corbeille : restaurable pendant 30 jours." onClose={fermer} bloquee={pending}>
          {demandeLeNom ? (
            <div className="flex flex-col gap-3 text-sm">
              <p className="font-semibold text-text">
                ⚠️ Attention : ce rôle n&apos;est pas vide.
                {nbProfils > 0 && ` Il contient ${nbProfils} profil${nbProfils > 1 ? "s" : ""}.`}
                {nbPresentiel > 0 && ` ${nbPresentiel} passage${nbPresentiel > 1 ? "s" : ""} en présentiel ${nbPresentiel > 1 ? "y sont rattachés" : "y est rattaché"}.`}
              </p>
              <div>
                <p className="font-semibold text-text">Partira dans la corbeille (restaurable 30 jours, puis effacé pour de bon) :</p>
                <ul className="ml-5 list-disc text-text-muted">
                  {nbProfils > 0 && <li>la liste des profils du rôle, avec leurs statuts, leurs notes et les avis du réal ;</li>}
                  {selftapes > 0 && (
                    <li>
                      les vidéos des {selftapes} selftape{selftapes > 1 ? "s" : ""} déjà envoyée{selftapes > 1 ? "s" : ""} ;
                    </li>
                  )}
                  <li>le texte, les questions et les réglages du rôle, ses invitations et ses envois aux agents.</li>
                </ul>
                <p className="mt-1 text-text-muted">
                  Les fiches des profils restent dans la base{nbPresentiel > 0 ? " ; les passages en présentiel restent, sans rôle" : ""}.
                </p>
              </div>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-text">
                  Pour confirmer, écris le nom du rôle : <span className="select-all">{nom}</span>
                </span>
                <Input
                  value={saisi}
                  onChange={(e) => setSaisi(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") supprimer();
                  }}
                  placeholder="Nom du rôle"
                  autoComplete="off"
                  autoFocus
                />
              </label>
            </div>
          ) : (
            <p className="text-sm text-text-muted">
              Ce rôle est vide : aucun profil dedans. Son texte, ses questions et ses réglages partent dans la corbeille pour 30 jours.
            </p>
          )}
          {erreur && (
            <p role="alert" className="rounded-[12px] border border-border-strong px-3 py-2 text-sm font-semibold text-text">
              ✕ {erreur}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="ghost" onClick={fermer} disabled={pending}>
              Annuler, garder le rôle
            </Button>
            <Button type="button" variant="danger" onClick={supprimer} disabled={!pret || pending}>
              {pending ? "Suppression…" : "Supprimer définitivement"}
            </Button>
          </div>
        </Modale>
      )}
    </>
  );
}
