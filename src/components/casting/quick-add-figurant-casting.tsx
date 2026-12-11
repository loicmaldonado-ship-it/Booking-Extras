"use client";

import Image from "@/components/ui/image";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { nomComplet } from "@/lib/noms";
import { ageOnDate } from "@/lib/minors/model";
import { Button } from "@/components/ui/button";
import { Modale } from "@/components/ui/modale";
import { messageChoixProfils, useChoixProfils } from "@/components/figurants/use-choix-profils";
import { portraitsDeProfils } from "@/lib/figurants/choix-actions";
import { chercherProfils } from "@/lib/figurants/recherche-choix";
import { autresRolesDuProjet } from "@/lib/projets/choix-actions";
import { addFigurantToCastingRole } from "@/lib/casting/actions";

// Nombre de profils montrés d'un coup : au-delà, la fenêtre dit combien il en reste et propose d'en afficher plus.
const PAR_PAGE = 30;

// « + Ajouter un profil depuis la base » (10/12/2026) : une fenêtre de recherche, plus une petite liste de 12 noms.
// Tous les profils trouvés sont annoncés (« 87 profils »), avec photo, âge et ville pour reconnaître la bonne personne ;
// ceux déjà dans le rôle restent visibles (« Déjà dans ce rôle ») ; on peut en ajouter plusieurs sans refermer.
export function QuickAddFigurantCasting({
  roleId,
  roleNom,
  alreadyAddedIds,
}: {
  roleId: string;
  roleNom: string;
  alreadyAddedIds: string[];
}) {
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const [recherche, setRecherche] = useState("");
  const [nbAffiches, setNbAffiches] = useState(PAR_PAGE);
  // État de chaque profil cliqué dans cette fenêtre : en cours, ajouté, ou le refus du serveur (écrit sous son nom).
  const [etats, setEtats] = useState<Record<string, "ajout" | "ajoute" | { erreur: string }>>({});
  const [portraits, setPortraits] = useState<Record<string, string | null>>({});
  // Autres rôles du projet où chaque profil est déjà (« Déjà dans : … »), chargés à l'ouverture.
  const [autresRoles, setAutresRoles] = useState<Record<string, string[]>>({});
  // Profils chargés à l'ouverture de la fenêtre (voir use-choix-profils.ts).
  const choix = useChoixProfils();
  const profils = choix.profils;

  const dejaDansRole = useMemo(() => new Set(alreadyAddedIds), [alreadyAddedIds]);
  // La frappe reste fluide même avec des milliers de profils : la liste suit avec un léger retard.
  const rechercheSuivie = useDeferredValue(recherche);
  const { resultats, total } = useMemo(
    () => chercherProfils(profils ?? [], rechercheSuivie, nbAffiches),
    [profils, rechercheSuivie, nbAffiches]
  );
  const nbAjoutes = Object.values(etats).filter((e) => e === "ajoute").length;

  // Photos : seulement pour les profils affichés, une fois la frappe posée.
  const aCharger = resultats.filter((f) => !(f.id in portraits)).map((f) => f.id);
  const cleACharger = aCharger.join(",");
  useEffect(() => {
    if (!ouvert || !cleACharger) return;
    const ids = cleACharger.split(",");
    let actif = true;
    const attente = setTimeout(() => {
      portraitsDeProfils(ids)
        .then((res) => {
          if (!actif) return;
          const recus = res.portraits ?? {};
          setPortraits((p) => ({ ...p, ...Object.fromEntries(ids.map((id) => [id, recus[id] ?? null])) }));
        })
        .catch(() => {
          if (actif) setPortraits((p) => ({ ...p, ...Object.fromEntries(ids.map((id) => [id, null])) }));
        });
    }, 250);
    return () => {
      actif = false;
      clearTimeout(attente);
    };
  }, [ouvert, cleACharger]);

  function ouvrir() {
    setOuvert(true);
    choix.charger();
    autresRolesDuProjet(roleId).then((r) => setAutresRoles(r.roles)).catch(() => {});
  }

  function fermer() {
    setOuvert(false);
    setRecherche("");
    setNbAffiches(PAR_PAGE);
    setEtats({});
    setPortraits({});
    setAutresRoles({});
    choix.oublier();
  }

  async function ajouter(figurantId: string) {
    setEtats((e) => ({ ...e, [figurantId]: "ajout" }));
    try {
      const res = await addFigurantToCastingRole(roleId, figurantId);
      if (res?.error) {
        setEtats((e) => ({ ...e, [figurantId]: { erreur: res.error! } }));
        return;
      }
      setEtats((e) => ({ ...e, [figurantId]: "ajoute" }));
      router.refresh();
    } catch {
      setEtats((e) => ({ ...e, [figurantId]: { erreur: "L'ajout n'a pas abouti. Réessaie." } }));
    }
  }

  const saisie = rechercheSuivie.trim().length > 0;

  return (
    <>
      <Button type="button" variant="secondary" onClick={ouvrir}>
        + Ajouter un profil depuis la base
      </Button>

      {ouvert && (
        <Modale titre={`Ajouter un profil au rôle « ${roleNom} »`} sousTitre="Depuis la base : cherche par prénom, par nom, ou les deux." onClose={fermer} large>
          <div className="flex flex-col gap-3">
            <input
              autoFocus
              value={recherche}
              onChange={(e) => {
                setRecherche(e.target.value);
                setNbAffiches(PAR_PAGE);
              }}
              placeholder="Prénom, nom, ou les deux…"
              aria-label="Chercher un profil par son nom"
              className="w-full rounded-full border-2 border-border-strong bg-ink px-4 py-2.5 text-base outline-none focus:border-coral"
            />

            {/* Ce que la fenêtre a trouvé, toujours écrit : plus de liste coupée sans le dire. */}
            <p className="text-sm text-text" aria-live="polite">
              {!profils ? (
                messageChoixProfils(choix.erreur)
              ) : !saisie ? (
                <>
                  <strong>{profils.length}</strong> profil{profils.length > 1 ? "s" : ""} dans la base. Tape un prénom, un nom, ou les deux.
                </>
              ) : total === 0 ? (
                <strong>Aucun profil de ce nom dans la base.</strong>
              ) : (
                <>
                  <strong>
                    {total} profil{total > 1 ? "s" : ""} trouvé{total > 1 ? "s" : ""}
                  </strong>
                  {total > resultats.length && ` : les ${resultats.length} premiers sont affichés. Ajoute le nom de famille pour resserrer.`}
                </>
              )}
            </p>

            {profils && saisie && total === 0 && (
              <p className="rounded-xl border-2 border-border-strong bg-ink-raised px-3 py-2 text-sm text-text">
                Vérifie l&apos;orthographe, ou essaie avec le nom de famille seul. Si la personne n&apos;a pas encore de fiche, ferme cette
                fenêtre et utilise <strong>⚡ Ajout rapide</strong> : sa fiche est créée et ajoutée au rôle.
              </p>
            )}

            {resultats.length > 0 && (
              <ul aria-label="Profils trouvés" className="flex max-h-[55vh] flex-col overflow-y-auto rounded-xl border-2 border-border-strong">
                {resultats.map((f) => {
                  const etat = etats[f.id];
                  const dansRole = dejaDansRole.has(f.id) || etat === "ajoute";
                  const age = ageOnDate(f.date_naissance);
                  const infos = [age !== null ? `${age} ans` : null, f.ville || null].filter(Boolean).join(" · ");
                  return (
                    <li key={f.id} className="flex items-center gap-3 border-b border-border px-3 py-2.5 last:border-b-0">
                      <span className="relative h-[72px] w-14 shrink-0 overflow-hidden rounded-md border border-border bg-ink-raised">
                        {portraits[f.id] ? (
                          <Image src={portraits[f.id]!} alt="" fill sizes="56px" className="object-cover" />
                        ) : (
                          <span className="flex h-full items-center justify-center px-0.5 text-center text-[10px] text-text-muted">
                            {f.id in portraits ? "Pas de photo" : "…"}
                          </span>
                        )}
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="break-words text-sm font-semibold text-text">
                          {nomComplet(f)}
                          {f.est_comedien && <span className="ml-2 text-xs font-normal text-text-muted">comédien·ne</span>}
                        </span>
                        {infos && <span className="text-xs text-text-muted">{infos}</span>}
                        {autresRoles[f.id]?.length ? (
                          <span className="text-xs font-semibold text-text">🎬 Déjà dans : {autresRoles[f.id].join(", ")}</span>
                        ) : null}
                        {typeof etat === "object" && (
                          <span role="alert" className="text-xs font-semibold text-danger">
                            {etat.erreur}
                          </span>
                        )}
                      </span>
                      {dansRole ? (
                        <span className="shrink-0 whitespace-nowrap rounded-full bg-ink-raised-2 px-2.5 py-1 text-xs font-bold text-text">
                          {etat === "ajoute" ? "✓ Ajouté·e au rôle" : "Déjà dans ce rôle"}
                        </span>
                      ) : (
                        <Button type="button" variant="secondary" taille="petit" className="shrink-0" disabled={etat === "ajout"} onClick={() => ajouter(f.id)}>
                          {etat === "ajout" ? "Ajout…" : "＋ Ajouter"}
                        </Button>
                      )}
                    </li>
                  );
                })}
                {total > resultats.length && (
                  <li className="p-2">
                    <button
                      type="button"
                      onClick={() => setNbAffiches((n) => n + PAR_PAGE)}
                      className="rounded-full border-2 border-border-strong px-3 py-1 text-xs font-semibold text-text hover:border-coral"
                    >
                      Afficher plus ({total - resultats.length} restant{total - resultats.length > 1 ? "s" : ""})
                    </button>
                  </li>
                )}
              </ul>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" onClick={fermer}>
                {nbAjoutes > 0 ? "Terminé" : "Fermer"}
              </Button>
              {nbAjoutes > 0 && (
                <span className="text-sm font-medium text-text">
                  {nbAjoutes} profil{nbAjoutes > 1 ? "s" : ""} ajouté{nbAjoutes > 1 ? "s" : ""} au rôle.
                </span>
              )}
            </div>
          </div>
        </Modale>
      )}
    </>
  );
}
