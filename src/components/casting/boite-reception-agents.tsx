"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { accepterProposition, refuserProposition, envoyerRetourAgent } from "@/lib/casting/agents-actions";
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
  photoUrls: string[];
  creeLe: string;
  traiteLe: string | null;
};

export type RoleChoix = { id: string; nom: string };
export type AgentRetour = { id: string; nom: string; agence: string | null; email: string | null; actif: boolean };

const TOUS = "tous";
const nomProfil = (p: { prenom: string; nom: string }) => `${p.prenom} ${p.nom.toUpperCase()}`;
const jour = (iso: string) => new Date(iso).toLocaleDateString("fr-FR");

// Boîte de réception : une proposition attend ta décision avant d'entrer dans un rôle. Des onglets par agent
// rangent les propositions ; on peut les mettre dans un autre rôle que celui visé, et écrire à l'agent en retour.
export function BoiteReceptionAgents({
  propositions,
  roles,
  agents,
}: {
  propositions: PropositionRecue[];
  roles: RoleChoix[];
  agents: AgentRetour[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [onglet, setOnglet] = useState<string>(TOUS);
  // Rôle choisi par proposition (par défaut : celui que l'agent visait).
  const [rolesChoisis, setRolesChoisis] = useState<Record<string, string>>({});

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

  // Les propositions en attente sont rangées par rôle visé.
  const parRole = new Map<string, PropositionRecue[]>();
  for (const p of enAttente) parRole.set(p.roleId, [...(parRole.get(p.roleId) ?? []), p]);

  function traiter(p: PropositionRecue, accepter: boolean) {
    setErreur(null);
    setMessage(null);
    const roleId = rolesChoisis[p.id] ?? p.roleId;
    const roleNom = roles.find((r) => r.id === roleId)?.nom ?? p.roleNom;
    startTransition(async () => {
      const res = accepter ? await accepterProposition(p.id, roleId) : await refuserProposition(p.id);
      if (res.error) setErreur(res.error);
      else if (accepter) setMessage(`${nomProfil(p)} est dans « ${roleNom} ».`);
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

          {enAttente.length === 0 && <p className="text-sm text-text-muted">Rien à traiter{agentCourant ? ` pour ${agentCourant.nom}` : ""}.</p>}

          {Array.from(parRole.entries()).map(([roleId, liste]) => (
            <div key={roleId} className="flex flex-col gap-3">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-text-muted">
                {liste[0].roleNom} <span className="font-normal normal-case">· {liste.length} proposition{liste.length > 1 ? "s" : ""}</span>
              </h3>
              {liste.map((p) => {
                const roleChoisi = rolesChoisis[p.id] ?? p.roleId;
                const autreRole = roleChoisi !== p.roleId;
                const nomRoleChoisi = roles.find((r) => r.id === roleChoisi)?.nom ?? p.roleNom;
                return (
                  <Card key={p.id} className="flex flex-col gap-3 p-4">
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <h4 className="text-base font-semibold">{nomProfil(p)}</h4>
                      <span className="text-xs text-text-muted">
                        proposé par {p.agentNom}
                        {p.agentAgence ? ` (${p.agentAgence})` : ""} · {jour(p.creeLe)}
                      </span>
                    </div>
                    {p.photoUrls.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {p.photoUrls.map((u) => (
                          // eslint-disable-next-line @next/next/no-img-element -- URL signée du stockage
                          <img key={u} src={u} alt="" className="h-40 w-32 rounded-lg object-cover" />
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-text-muted">Aucune photo envoyée.</p>
                    )}
                    <p className="text-sm text-text-muted">
                      {[p.age ? `Âge : ${p.age}` : null, p.taille ? `Taille : ${p.taille}` : null].filter(Boolean).join(" · ")}
                    </p>
                    <div className="flex flex-wrap gap-2 text-sm">
                      {p.lienPage && (
                        <a href={p.lienPage} target="_blank" rel="noreferrer noopener" className="font-medium text-coral hover:underline">
                          🔗 Sa page de comédien·ne
                        </a>
                      )}
                      {p.lienBandeDemo && (
                        <a href={p.lienBandeDemo} target="_blank" rel="noreferrer noopener" className="font-medium text-coral hover:underline">
                          🎬 Sa bande démo
                        </a>
                      )}
                    </div>
                    {p.note && <p className="whitespace-pre-wrap rounded-lg bg-ink px-3 py-2 text-sm">{p.note}</p>}
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="flex items-center gap-2 text-sm">
                        <span className="font-medium">Rôle :</span>
                        <select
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
                        </select>
                      </label>
                      <Button type="button" disabled={pending} onClick={() => traiter(p, true)}>
                        {autreRole ? `Ajouter à « ${nomRoleChoisi} »` : "Ajouter au rôle"}
                      </Button>
                      <Button type="button" variant="ghost" disabled={pending} onClick={() => traiter(p, false)}>
                        Refuser
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          ))}

          {traitees.length > 0 && (
            <details className="rounded-lg border border-border-strong px-3 py-2">
              <summary className="cursor-pointer text-sm font-semibold">Déjà traitées ({traitees.length})</summary>
              <ul className="mt-2 flex flex-col gap-1 text-sm">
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
                  </li>
                ))}
              </ul>
            </details>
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
  const parDefaut = corpsRetourAgentParDefaut(retenus, refuses);
  // null = on suit le message composé ; dès que tu écris, ton texte reste (même si d'autres profils sont traités).
  const [sujetSaisi, setSujetSaisi] = useState<string | null>(null);
  const [corpsSaisi, setCorpsSaisi] = useState<string | null>(null);
  const [resultat, setResultat] = useState<{ ok: boolean; texte: string } | null>(null);
  const sujet = sujetSaisi ?? SUJET_RETOUR_AGENT_PAR_DEFAUT;
  const corps = corpsSaisi ?? parDefaut;
  const peutEnvoyer = !!agent.email && !pending;

  function envoyer() {
    if (!agent.email) return;
    if (!window.confirm(`Envoyer ce message à ${agent.nom} (${agent.email}) ?`)) return;
    setResultat(null);
    startTransition(async () => {
      const res = await envoyerRetourAgent(agent.id, sujet, corps);
      setResultat(res.error ? { ok: false, texte: res.error } : { ok: true, texte: res.message ?? "Envoyé." });
    });
  }

  return (
    <details className="rounded-lg border border-border-strong px-3 py-2">
      <summary className="cursor-pointer text-sm font-semibold">✉️ Faire un retour à {agent.nom} par email</summary>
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
