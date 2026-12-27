"use client";

import { useConfirmation } from "@/components/ui/confirmation";
import { SelectMenu } from "@/components/ui/menu-choix";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { ZoomButton } from "@/components/ui/zoomable-image";
import {
  accepterProposition,
  refuserProposition,
  envoyerRetourAgent,
  importerPhotosDePage,
  importerPhotosDeLAgent,
  corrigerLienPage,
  majAgent,
  retirerPhotoProposition,
  type ApercuPage,
  type ResultatPhotosAgent,
} from "@/lib/casting/agents-actions";
import { SUJET_RETOUR_AGENT_PAR_DEFAUT, corpsRetourAgentParDefaut } from "@/lib/casting/agents-mail";

export type PropositionRecue = {
  id: string;
  agentId: string;
  agentNom: string;
  agentAgence: string | null;
  roleId: string;
  roleNom: string;
  statut: "en_attente" | "acceptee" | "refusee";
  prenom: string;
  nom: string;
  age: string | null;
  taille: string | null;
  lienPage: string | null;
  lienBandeDemo: string | null;
  note: string | null;
  photos: { chemin: string; url: string }[];
  // Fiche dès la proposition (08/12/2026) : la personne est déjà dans le rôle du Casting.
  dansLeCasting: boolean;
  creeLe: string;
  traiteLe: string | null;
};

export type RoleChoix = { id: string; nom: string };
export type AgentRetour = {
  id: string;
  nom: string;
  agence: string | null;
  email: string | null;
  actif: boolean;
  token: string;
  afficherRepliques: boolean;
};

const TOUS = "tous";
const TRAITEES = "traitees";
const nomProfil = (p: { prenom: string; nom: string }) => `${p.prenom} ${p.nom.toUpperCase()}`;
const jour = (iso: string) => new Date(iso).toLocaleDateString("fr-FR");

// Boîte de réception : une proposition attend ta décision avant d'entrer dans un rôle. Des onglets par agent
// rangent les propositions ; on peut les mettre dans un autre rôle que celui visé, et écrire à l'agent en retour.
export function BoiteReceptionAgents({
  propositions,
  roles,
  agents,
  origin,
}: {
  propositions: PropositionRecue[];
  roles: RoleChoix[];
  agents: AgentRetour[];
  origin: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const { confirmer, fenetre } = useConfirmation();
  const [erreur, setErreur] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [onglet, setOnglet] = useState<string>(TOUS);
  // Sous-onglets : tous les rôles, un rôle précis, ou les propositions déjà traitées.
  const [sousOnglet, setSousOnglet] = useState<string>(TOUS);
  // Rôle choisi par proposition (par défaut : celui que l'agent visait).
  const [rolesChoisis, setRolesChoisis] = useState<Record<string, string>>({});
  // Aperçu de la page de comédien·ne, par proposition (rempli quand on importe les photos de la page).
  const [apercus, setApercus] = useState<Record<string, ApercuPage>>({});
  const [importEnCours, setImportEnCours] = useState<string | null>(null);
  // Import pour toutes les propositions d'un agent : résultat par personne.
  const [lotEnCours, setLotEnCours] = useState(false);
  const [lot, setLot] = useState<ResultatPhotosAgent[] | null>(null);
  const [lienCopie, setLienCopie] = useState<string | null>(null);

  const aTraiter = propositions.filter((p) => p.statut === "en_attente");
  // Un onglet par agent qui a au moins une proposition, du plus de propositions en attente au moins.
  const agentsAvecPropositions = Array.from(new Set(propositions.map((p) => p.agentId)))
    .map((id) => {
      const siennes = propositions.filter((p) => p.agentId === id);
      return { id, nom: siennes[0].agentNom, agence: siennes[0].agentAgence, enAttente: siennes.filter((p) => p.statut === "en_attente").length };
    })
    .sort((a, b) => b.enAttente - a.enAttente || a.nom.localeCompare(b.nom, "fr"));
  const ongletEffectif = onglet === TOUS || agentsAvecPropositions.some((a) => a.id === onglet) ? onglet : TOUS;
  const visibles = propositions.filter((p) => ongletEffectif === TOUS || p.agentId === ongletEffectif);
  const enAttente = visibles.filter((p) => p.statut === "en_attente");
  const traitees = visibles.filter((p) => p.statut !== "en_attente");
  const agentCourant = agents.find((a) => a.id === ongletEffectif) ?? null;

  // Sous-onglets par rôle : ceux qui ont des propositions, dans l'ordre des rôles du projet.
  const rolesDuPerimetre = roles
    .filter((r) => visibles.some((p) => p.roleId === r.id))
    .map((r) => ({ ...r, enAttente: enAttente.filter((p) => p.roleId === r.id).length }));
  const sousOngletEffectif = sousOnglet === TOUS || sousOnglet === TRAITEES || rolesDuPerimetre.some((r) => r.id === sousOnglet) ? sousOnglet : TOUS;
  const roleChoisiOnglet = sousOngletEffectif === TOUS || sousOngletEffectif === TRAITEES ? null : sousOngletEffectif;
  const enAttenteVue = sousOngletEffectif === TRAITEES ? [] : roleChoisiOnglet ? enAttente.filter((p) => p.roleId === roleChoisiOnglet) : enAttente;
  // Les propositions affichées sont rangées par rôle visé.
  const parRole = new Map<string, PropositionRecue[]>();
  for (const p of enAttenteVue) parRole.set(p.roleId, [...(parRole.get(p.roleId) ?? []), p]);

  async function traiter(p: PropositionRecue, accepter: boolean) {
    setErreur(null);
    setMessage(null);
    const roleId = rolesChoisis[p.id] ?? p.roleId;
    const roleNom = roles.find((r) => r.id === roleId)?.nom ?? p.roleNom;
    if (
      !accepter &&
      p.dansLeCasting &&
      !(await confirmer({
        titre: `Refuser ${nomProfil(p)} ?`,
        detail: `Le profil sera retiré de « ${p.roleNom} » dans le Casting, avec les photos de cette proposition (sa fiche aussi si elle n'a servi qu'à ça). Ça ne se rattrape pas.`,
        bouton: "Oui, refuser",
        efface: `efface-${p.id}`,
      }))
    )
      return;
    startTransition(async () => {
      const res = accepter ? await accepterProposition(p.id, roleId) : await refuserProposition(p.id);
      if (res.error) setErreur(res.error);
      else if (accepter) setMessage(`${nomProfil(p)} est dans « ${roleNom} ».`);
      router.refresh();
    });
  }

  function importerPage(p: PropositionRecue, forcer = false) {
    setErreur(null);
    setMessage(null);
    setImportEnCours(p.id);
    startTransition(async () => {
      const res = await importerPhotosDePage(p.id, forcer);
      setImportEnCours(null);
      if (res.error) setErreur(res.error);
      else if (res.apercu) setApercus((prev) => ({ ...prev, [p.id]: res.apercu as ApercuPage }));
      router.refresh();
    });
  }

  async function copierLien(a: AgentRetour) {
    const lien = `${origin}/agent/${a.token}`;
    try {
      await navigator.clipboard.writeText(lien);
      setLienCopie(a.id);
      setTimeout(() => setLienCopie((c) => (c === a.id ? null : c)), 2000);
    } catch {
      window.prompt("Copie le lien :", lien);
    }
  }

  function majLien(a: AgentRetour, patch: { actif?: boolean; afficherRepliques?: boolean }) {
    setErreur(null);
    startTransition(async () => {
      const res = await majAgent(a.id, patch);
      if (res.error) setErreur(res.error);
      router.refresh();
    });
  }

  // `forcerIds` : « Importer quand même » sur les lignes où le nom n'a pas été trouvé ; leurs nouveaux résultats
  // remplacent les anciens dans la liste, le reste ne bouge pas.
  function importerPourTous(lienId: string, forcerIds?: string[]) {
    setErreur(null);
    setMessage(null);
    if (!forcerIds) setLot(null);
    setLotEnCours(true);
    startTransition(async () => {
      const res = await importerPhotosDeLAgent(lienId, forcerIds);
      setLotEnCours(false);
      if (res.error) setErreur(res.error);
      else if (forcerIds) {
        const nouveaux = new Map((res.resultats ?? []).map((r) => [r.propositionId, r]));
        setLot((prev) => (prev ?? []).map((r) => nouveaux.get(r.propositionId) ?? r));
      } else setLot(res.resultats ?? null);
      router.refresh();
    });
  }

  async function retirerPhoto(p: PropositionRecue, chemin: string) {
    if (!(await confirmer({ titre: "Supprimer cette photo de la proposition ?", efface: `efface-${chemin}` }))) return;
    setErreur(null);
    startTransition(async () => {
      const res = await retirerPhotoProposition(p.id, chemin);
      if (res.error) setErreur(res.error);
      router.refresh();
    });
  }

  const pastille = (n: number) =>
    n > 0 ? <span className="rounded-full bg-coral px-1.5 text-xs font-bold text-white">{n}</span> : null;
  const boutonOnglet = (id: string, libelle: string, n: number) => {
    const actif = ongletEffectif === id;
    return (
      <button
        key={id}
        type="button"
        aria-pressed={actif}
        onClick={() => setOnglet(id)}
        className={cn(
          "-mb-0.5 flex items-center gap-1.5 rounded-t-xl border-2 px-3.5 py-2 text-sm font-medium transition-colors",
          actif ? "border-border border-b-ink bg-ink text-text" : "border-transparent text-text-muted hover:bg-ink-raised hover:text-text"
        )}
      >
        {libelle}
        {pastille(n)}
      </button>
    );
  };

  return (
    <section className="flex flex-col gap-3">
      {fenetre}
      <h2 className="text-lg font-semibold">
        Propositions à traiter <span className="text-text-muted">({aTraiter.length})</span>
      </h2>
      {erreur && <p className="text-sm text-danger">{erreur}</p>}
      {message && <p className="text-sm font-medium text-turquoise">{message}</p>}
      {propositions.length === 0 ? (
        <p className="text-sm text-text-muted">Rien en attente. Les propositions des agents arrivent ici, avant d&apos;entrer dans un rôle.</p>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-1 border-b-2 border-border" role="group" aria-label="Agents">
            {boutonOnglet(TOUS, "Tous les agents", aTraiter.length)}
            {agentsAvecPropositions.map((a) => boutonOnglet(a.id, a.nom, a.enAttente))}
          </div>

          {agentCourant && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold">
                {agentCourant.nom}
                {agentCourant.agence ? <span className="font-normal text-text-muted"> · {agentCourant.agence}</span> : null}
              </span>
              {!agentCourant.actif && <span className="rounded-full bg-danger/15 px-2.5 py-0.5 text-xs font-medium text-danger">Lien coupé</span>}
              {[
                { cle: "copier", libelle: lienCopie === agentCourant.id ? "✓ Lien copié" : "🔗 Copier son lien", action: () => copierLien(agentCourant) },
                {
                  cle: "repliques",
                  libelle: agentCourant.afficherRepliques ? "Répliques d'essai : visibles" : "Répliques d'essai : cachées",
                  action: () => majLien(agentCourant, { afficherRepliques: !agentCourant.afficherRepliques }),
                },
                {
                  cle: "actif",
                  libelle: agentCourant.actif ? "Couper le lien" : "Réactiver le lien",
                  action: () => majLien(agentCourant, { actif: !agentCourant.actif }),
                },
              ].map((b) => (
                <button
                  key={b.cle}
                  type="button"
                  disabled={pending}
                  onClick={b.action}
                  className="rounded-full border-2 border-border-strong px-3 py-1 text-xs font-semibold hover:border-coral disabled:opacity-40"
                >
                  {b.libelle}
                </button>
              ))}
            </div>
          )}

          {agentCourant && enAttente.some((p) => p.lienPage) && (
            <div className="flex flex-col gap-2 rounded-lg border border-border-strong px-3 py-2">
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" disabled={pending} onClick={() => importerPourTous(agentCourant.id)}>
                  {lotEnCours ? "Lecture des pages…" : "📥 Photos pour toustes"}
                </Button>
                <span className="text-xs text-text-muted">
                  Importe les photos de la page de chacun·e ({enAttente.filter((p) => p.lienPage).length} avec un lien). Le nom est vérifié sur chaque page :
                  s&apos;il n&apos;y est pas, rien n&apos;est importé, mais tu peux cliquer sur « Importer quand même ».
                </span>
              </div>
              {lot && (
                <ul className="flex flex-col gap-1 text-sm">
                  {lot.map((r) => (
                    <li key={r.propositionId} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className={r.etat === "ok" ? "font-semibold text-turquoise" : r.etat === "vide" ? "font-semibold text-text-muted" : "font-semibold text-danger"}>
                        {r.etat === "ok" ? "✓" : r.etat === "vide" ? "–" : "⚠️"}
                      </span>
                      <span className="font-medium">{r.nom}</span>
                      <span className="text-text-muted">{r.message}</span>
                      {r.etat === "nom" && (
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => importerPourTous(agentCourant.id, [r.propositionId])}
                          className="rounded-full border-2 border-border-strong px-3 py-0.5 text-xs font-semibold hover:border-coral disabled:opacity-50"
                        >
                          Importer quand même
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {lot && lot.filter((r) => r.etat === "nom").length > 1 && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() =>
                      importerPourTous(
                        agentCourant.id,
                        lot.filter((r) => r.etat === "nom").map((r) => r.propositionId)
                      )
                    }
                    className="rounded-full border-2 border-border-strong px-3 py-1 text-xs font-semibold hover:border-coral disabled:opacity-50"
                  >
                    Tout importer quand même ({lot.filter((r) => r.etat === "nom").length})
                  </button>
                  <span className="text-xs text-text-muted">Si tu as vérifié que ce sont les bonnes pages. Tu pourras retirer une photo avec ✕.</span>
                </div>
              )}
            </div>
          )}

          {(rolesDuPerimetre.length > 1 || traitees.length > 0) && (
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Rôles">
              {(() => {
                const puce = (id: string, libelle: string, n: number, pastilleCorail: boolean) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={sousOngletEffectif === id}
                    onClick={() => setSousOnglet(id)}
                    className={cn(
                      "flex items-center gap-1.5 rounded-full border-2 px-3 py-1 text-sm font-semibold transition-colors",
                      sousOngletEffectif === id ? "border-coral bg-coral text-white" : "border-border-strong hover:border-coral"
                    )}
                  >
                    {libelle}
                    <span className={cn("rounded-full px-1.5 text-xs font-bold", sousOngletEffectif === id ? "bg-white/25" : pastilleCorail && n > 0 ? "bg-coral text-white" : "bg-ink-raised-2 text-text-muted")}>{n}</span>
                  </button>
                );
                return (
                  <>
                    {puce(TOUS, "Tous les rôles", enAttente.length, true)}
                    {rolesDuPerimetre.map((r) => puce(r.id, r.nom, r.enAttente, true))}
                    {traitees.length > 0 && puce(TRAITEES, "Déjà traitées", traitees.length, false)}
                  </>
                );
              })()}
            </div>
          )}

          {sousOngletEffectif !== TRAITEES && enAttenteVue.length === 0 && (
            <p className="text-sm text-text-muted">
              Rien à traiter{roleChoisiOnglet ? ` pour « ${roles.find((r) => r.id === roleChoisiOnglet)?.nom ?? "ce rôle"} »` : agentCourant ? ` pour ${agentCourant.nom}` : ""}.
            </p>
          )}

          {Array.from(parRole.entries()).map(([roleId, liste]) => (
            <div key={roleId} className="flex flex-col gap-3">
              {!roleChoisiOnglet && (
                <h3 className="text-sm font-semibold uppercase tracking-wide text-text-muted">
                  {liste[0].roleNom} <span className="font-normal normal-case">· {liste.length} proposition{liste.length > 1 ? "s" : ""}</span>
                </h3>
              )}
              {liste.map((p) => {
                const roleChoisi = rolesChoisis[p.id] ?? p.roleId;
                const autreRole = roleChoisi !== p.roleId;
                const nomRoleChoisi = roles.find((r) => r.id === roleChoisi)?.nom ?? p.roleNom;
                return (
                  <Card key={p.id} id={`efface-${p.id}`} className="flex flex-col gap-3 p-4">
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <h4 className="text-base font-semibold">{nomProfil(p)}</h4>
                      <span className="text-xs text-text-muted">
                        proposé par {p.agentNom}
                        {p.agentAgence ? ` (${p.agentAgence})` : ""} · {jour(p.creeLe)}
                      </span>
                    </div>
                    {p.photos.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {p.photos.map((ph, i) => (
                          <div key={ph.chemin} id={`efface-${ph.chemin}`} className="relative">
                            {/* eslint-disable-next-line @next/next/no-img-element -- URL signée du stockage */}
                            <img src={ph.url} alt="" className="h-40 w-32 rounded-lg object-cover" />
                            <ZoomButton src={ph.url} gallery={p.photos.map((x) => ({ src: x.url }))} index={i} />
                            <button
                              type="button"
                              disabled={pending}
                              onClick={() => retirerPhoto(p, ph.chemin)}
                              aria-label="Retirer cette photo"
                              title="Retirer cette photo"
                              className="absolute right-1 top-1 rounded-full border-2 border-border-strong bg-ink px-2 text-xs font-bold hover:border-danger hover:text-danger"
                            >
                              ✕
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-text-muted">Aucune photo envoyée.</p>
                    )}
                    <p className="text-sm text-text-muted">
                      {[p.age ? `Âge : ${p.age}` : null, p.taille ? `Taille : ${p.taille}` : null].filter(Boolean).join(" · ")}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      {p.lienPage && (
                        <>
                          <a href={p.lienPage} target="_blank" rel="noreferrer noopener" className="font-medium text-coral hover:underline">
                            🔗 Sa page de comédien·ne
                          </a>
                          <button
                            type="button"
                            disabled={pending}
                            onClick={() => importerPage(p)}
                            className="rounded-full border-2 border-border-strong px-3 py-1 text-xs font-semibold hover:border-coral disabled:opacity-50"
                          >
                            {importEnCours === p.id ? "Lecture de la page…" : "📥 Importer les photos de sa page"}
                          </button>
                        </>
                      )}
                      {p.lienBandeDemo && (
                        <a href={p.lienBandeDemo} target="_blank" rel="noreferrer noopener" className="font-medium text-coral hover:underline">
                          🎬 Sa bande démo
                        </a>
                      )}
                    </div>
                    <LienPageManuel p={p} />
                    {apercus[p.id] && (
                      <div className="flex flex-col gap-1 rounded-lg border border-border-strong px-3 py-2 text-sm">
                        {(apercus[p.id].titre || apercus[p.id].site) && (
                          <p className="font-semibold">
                            {apercus[p.id].titre}
                            {apercus[p.id].site ? <span className="font-normal text-text-muted"> · {apercus[p.id].site}</span> : null}
                          </p>
                        )}
                        {apercus[p.id].description && <p className="text-text-muted">{apercus[p.id].description}</p>}
                        {apercus[p.id].nomVerifie ? (
                          <p className="font-medium text-turquoise">✓ Le nom {nomProfil(p)} figure bien sur la page.</p>
                        ) : (
                          <>
                            <p className="font-semibold text-danger">
                              ⚠️ Le nom {nomProfil(p)} ne figure pas sur cette page : rien n&apos;a été importé. Ouvre la page pour vérifier que c&apos;est la bonne personne.
                            </p>
                            <div>
                              <button
                                type="button"
                                disabled={pending}
                                onClick={() => importerPage(p, true)}
                                className="rounded-full border-2 border-danger px-3 py-1 text-xs font-semibold text-danger hover:bg-danger hover:text-white disabled:opacity-50"
                              >
                                Importer quand même
                              </button>
                            </div>
                          </>
                        )}
                        {apercus[p.id].nomVerifie || apercus[p.id].ajoutees > 0 ? (
                          <p className={apercus[p.id].ajoutees > 0 ? "font-medium text-turquoise" : "text-text-muted"}>
                            {apercus[p.id].ajoutees > 0
                              ? `${apercus[p.id].ajoutees} photo${apercus[p.id].ajoutees > 1 ? "s" : ""} importée${apercus[p.id].ajoutees > 1 ? "s" : ""} : retire celles qui ne vont pas avec ✕.`
                              : "Aucune nouvelle photo trouvée sur cette page (certains sites les chargent après coup ou bloquent les robots) : ouvre-la avec le lien."}
                          </p>
                        ) : null}
                      </div>
                    )}
                    {p.note && <p className="whitespace-pre-wrap rounded-lg bg-ink px-3 py-2 text-sm">{p.note}</p>}
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="flex items-center gap-2 text-sm">
                        <span className="font-medium">Rôle :</span>
                        <SelectMenu
                          value={roleChoisi}
                          disabled={pending}
                          onChange={(e) => setRolesChoisis((prev) => ({ ...prev, [p.id]: e.target.value }))}
                          aria-label={`Rôle où ajouter ${nomProfil(p)}`}
                          className="max-w-[16rem] rounded-xl border-2 border-border-strong bg-ink px-3 py-1.5 text-sm font-semibold"
                        >
                          {roles.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.nom}
                              {r.id === p.roleId ? " (visé par l'agent)" : ""}
                            </option>
                          ))}
                        </SelectMenu>
                      </label>
                      <Button type="button" disabled={pending} onClick={() => traiter(p, true)}>
                        {p.dansLeCasting
                          ? autreRole
                            ? `✓ Retenir et déplacer dans « ${nomRoleChoisi} »`
                            : "✓ Retenir"
                          : autreRole
                            ? `Ajouter à « ${nomRoleChoisi} »`
                            : "Ajouter au rôle"}
                      </Button>
                      <Button type="button" variant="ghost" disabled={pending} onClick={() => traiter(p, false)}>
                        {p.dansLeCasting ? "Refuser (retirer du rôle)" : "Refuser"}
                      </Button>
                    </div>
                    {p.dansLeCasting && (
                      <p className="text-xs text-text-muted">
                        Déjà dans le Casting, dans « {p.roleNom} » (fiche sans coordonnées, avec celles de l&apos;agent). Les photos
                        importées de sa page vont aussi sur sa fiche.
                      </p>
                    )}
                  </Card>
                );
              })}
            </div>
          ))}

          {sousOngletEffectif === TRAITEES && traitees.length > 0 && (
            <div className="rounded-lg border border-border-strong px-3 py-2">
              <ul className="flex flex-col gap-1 text-sm">
                {traitees.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-baseline gap-x-2">
                    <span className={p.statut === "acceptee" ? "font-semibold text-turquoise" : "font-semibold text-text-muted"}>
                      {p.statut === "acceptee" ? "✓ Ajouté·e" : "✗ Refusé·e"}
                    </span>
                    <span className="font-medium">{nomProfil(p)}</span>
                    <span className="text-text-muted">
                      {p.statut === "acceptee" ? `dans « ${p.roleNom} »` : `pour « ${p.roleNom} »`}
                      {ongletEffectif === TOUS ? ` · ${p.agentNom}` : ""}
                      {p.traiteLe ? ` · ${jour(p.traiteLe)}` : ""}
                    </span>
                    {p.statut === "acceptee" && p.dansLeCasting && <LienPageManuel p={p} />}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {agentCourant && (
            <RetourAgent
              key={agentCourant.id}
              agent={agentCourant}
              retenus={traitees.filter((p) => p.statut === "acceptee").map((p) => ({ nom: nomProfil(p), role: p.roleNom }))}
              refuses={traitees.filter((p) => p.statut === "refusee").map((p) => ({ nom: nomProfil(p), role: p.roleNom }))}
            />
          )}
        </>
      )}
    </section>
  );
}

// Retour par mail à l'agent : le message est pré-rempli avec ses profils retenus / refusés, à relire et modifier.
function RetourAgent({
  agent,
  retenus,
  refuses,
}: {
  agent: AgentRetour;
  retenus: { nom: string; role: string }[];
  refuses: { nom: string; role: string }[];
}) {
  const [pending, startTransition] = useTransition();
  const { confirmer, fenetre } = useConfirmation();
  const parDefaut = corpsRetourAgentParDefaut(retenus, refuses);
  // null = on suit le message composé ; dès que tu écris, ton texte reste (même si d'autres profils sont traités).
  const [sujetSaisi, setSujetSaisi] = useState<string | null>(null);
  const [corpsSaisi, setCorpsSaisi] = useState<string | null>(null);
  const [resultat, setResultat] = useState<{ ok: boolean; texte: string } | null>(null);
  const sujet = sujetSaisi ?? SUJET_RETOUR_AGENT_PAR_DEFAUT;
  const corps = corpsSaisi ?? parDefaut;
  const peutEnvoyer = !!agent.email && !pending;

  async function envoyer() {
    if (!agent.email) return;
    if (!(await confirmer({ titre: `Envoyer ce message à ${agent.nom} (${agent.email}) ?`, bouton: "Oui, envoyer", reversible: true }))) return;
    setResultat(null);
    startTransition(async () => {
      const res = await envoyerRetourAgent(agent.id, sujet, corps);
      setResultat(res.error ? { ok: false, texte: res.error } : { ok: true, texte: res.message ?? "Envoyé." });
    });
  }

  return (
    <details className="rounded-lg border border-border-strong px-3 py-2">
      <summary className="cursor-pointer text-sm font-semibold">✉️ Faire un retour à {agent.nom} par email</summary>
      {fenetre}
      <div className="mt-2 flex flex-col gap-2">
        <p className="text-xs text-text-muted">
          {agent.email ? `Part à ${agent.email}.` : "Cet agent n'a pas d'adresse email : ajoute-la dans sa fiche pour pouvoir lui écrire."} Le message est
          pré-rempli avec ses profils retenus et refusés ; relis-le et modifie-le. <strong>{"{agent}"}</strong>, <strong>{"{projet}"}</strong> et{" "}
          <strong>{"{signature}"}</strong> sont remplacés à l&apos;envoi.
        </p>
        <input
          value={sujet}
          onChange={(e) => setSujetSaisi(e.target.value)}
          aria-label="Objet du retour"
          className="w-full rounded-xl border border-border bg-ink px-3.5 py-2.5 text-sm text-text outline-none transition-colors focus:border-coral"
        />
        <textarea
          value={corps}
          onChange={(e) => setCorpsSaisi(e.target.value)}
          aria-label="Message de retour"
          rows={10}
          className="w-full rounded-xl border border-border bg-ink px-3.5 py-2.5 text-sm text-text outline-none transition-colors focus:border-coral"
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" disabled={!peutEnvoyer} onClick={envoyer}>
            {pending ? "Envoi…" : "Envoyer le retour"}
          </Button>
          {corpsSaisi !== null && (
            <button
              type="button"
              onClick={() => {
                setSujetSaisi(null);
                setCorpsSaisi(null);
              }}
              className="rounded-full border-2 border-border-strong px-3 py-1 text-xs font-semibold hover:border-coral"
            >
              ↺ Recomposer d&apos;après ses profils
            </button>
          )}
        </div>
        {resultat && <p className={cn("text-sm font-medium", resultat.ok ? "text-turquoise" : "text-danger")}>{resultat.texte}</p>}
      </div>
    </details>
  );
}

// L'agent s'est trompé de lien (ou n'en a pas mis) : on colle la bonne page à la main, elle remplace la sienne (sur la
// proposition et sur la fiche) et ses photos descendent sur la fiche, comme avec « Importer les photos de sa page ».
function LienPageManuel({ p }: { p: PropositionRecue }) {
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const [lien, setLien] = useState(p.lienPage ?? "");
  const [pending, demarrer] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  const [apercu, setApercu] = useState<ApercuPage | null>(null);

  function importer(forcer: boolean) {
    setErreur(null);
    demarrer(async () => {
      const res = await corrigerLienPage(p.id, lien, forcer);
      if (res.error) setErreur(res.error);
      else if (res.apercu) setApercu(res.apercu);
      if (res.lien) setLien(res.lien);
      router.refresh();
    });
  }

  if (!ouvert) {
    return (
      <div>
        <button
          type="button"
          onClick={() => setOuvert(true)}
          className="rounded-full border-2 border-border-strong px-3 py-1 text-xs font-semibold hover:border-coral"
        >
          {p.lienPage ? "✏️ Mauvais lien ? Coller la bonne page" : "🔗 Ajouter sa page (pour ses photos)"}
        </button>
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col gap-2 rounded-lg border-2 border-border-strong px-3 py-2 text-sm">
      <label className="flex flex-col gap-1">
        <span className="text-xs font-semibold">Adresse de sa page (site de l&apos;agence, book en ligne…)</span>
        <input
          type="url"
          inputMode="url"
          value={lien}
          onChange={(e) => {
            setLien(e.target.value);
            setApercu(null);
          }}
          placeholder="https://agence.fr/comedien"
          className="w-full rounded-lg border border-border-strong bg-ink px-3 py-1.5 text-sm outline-none focus:border-coral"
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={pending || !lien.trim()}
          onClick={() => importer(false)}
          className="rounded-full border-2 border-coral bg-coral px-3 py-1 text-xs font-semibold text-ink disabled:opacity-50"
        >
          {pending ? "Lecture de la page…" : "📥 Enregistrer et importer ses photos"}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            setOuvert(false);
            setErreur(null);
            setApercu(null);
            setLien(p.lienPage ?? "");
          }}
          className="rounded-full border-2 border-border-strong px-3 py-1 text-xs font-semibold"
        >
          Fermer
        </button>
      </div>
      <p className="text-xs text-text-muted">
        Le lien remplace celui de l&apos;agent, ici et sur sa fiche (carte du Casting). Les photos vont sur sa fiche ; une
        photo qui ne va pas se retire avec ✕.
      </p>
      {erreur && <p role="alert" className="text-xs font-semibold text-danger">{erreur}</p>}
      {apercu && (
        <div className="flex flex-col gap-1 text-xs">
          {(apercu.titre || apercu.site) && (
            <p className="font-semibold">
              {apercu.titre}
              {apercu.site ? <span className="font-normal text-text-muted"> · {apercu.site}</span> : null}
            </p>
          )}
          {apercu.nomVerifie ? (
            <p className="font-medium text-turquoise">✓ Son nom figure bien sur la page.</p>
          ) : (
            <>
              <p className="font-semibold text-danger">
                ⚠️ Son nom ne figure pas sur cette page : rien n&apos;a été importé. Ouvre la page pour vérifier que c&apos;est la bonne personne.
              </p>
              <div className="flex flex-wrap gap-2">
                <a href={lien} target="_blank" rel="noreferrer noopener" className="font-medium text-coral hover:underline">
                  Ouvrir la page
                </a>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => importer(true)}
                  className="rounded-full border-2 border-danger px-3 py-1 font-semibold text-danger hover:bg-danger hover:text-white disabled:opacity-50"
                >
                  Importer quand même
                </button>
              </div>
            </>
          )}
          {(apercu.nomVerifie || apercu.ajoutees > 0) && (
            <p className={apercu.ajoutees > 0 ? "font-medium text-turquoise" : "text-text-muted"}>
              {apercu.ajoutees > 0
                ? `${apercu.ajoutees} photo${apercu.ajoutees > 1 ? "s" : ""} importée${apercu.ajoutees > 1 ? "s" : ""} sur sa fiche.`
                : "Aucune nouvelle photo trouvée sur cette page (certains sites les chargent après coup ou bloquent les robots)."}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
