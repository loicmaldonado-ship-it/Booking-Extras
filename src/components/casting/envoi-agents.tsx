"use client";

import { SelectMenu } from "@/components/ui/menu-choix";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useConfirmation } from "@/components/ui/confirmation";
import { Input, Textarea } from "@/components/ui/field";
import { AgentNomInput } from "@/components/agents/agent-nom-input";
import { envoyerLiensAgents, supprimerModeleAgent, type ResultatEnvoiAgent } from "@/lib/casting/agents-actions";
import { CORPS_AGENT_PAR_DEFAUT, SUJET_AGENT_PAR_DEFAUT } from "@/lib/casting/agents-mail";
import { BoutonApercuPdf } from "@/components/casting/apercu-pdf";
import { cn } from "@/lib/cn";

export type LienAgentEnvoi = {
  id: string;
  baseId: string | null;
  nom: string;
  agence: string | null;
  email: string | null;
  actif: boolean;
  dernierEnvoi: string | null;
};

export type ModeleEnvoiAgent = { id: string; nom: string; sujet: string; corps: string };

export type PdfRoleAgent = { roleId: string; nom: string; fichier: string };

type Ajoute = { baseId: string; nom: string; agence: string | null; email: string | null };

// Envoi groupé : on coche les agents du projet, on ajoute d'autres agents de la base, et le
// lien personnel de chacun part par email (créé au passage s'il n'existe pas encore).
export function EnvoiAgents({
  projetId,
  liens,
  pdfRoles = [],
  nbRolesOuverts = 0,
  sujetParDefaut = SUJET_AGENT_PAR_DEFAUT,
  corpsParDefaut = CORPS_AGENT_PAR_DEFAUT,
  dernierMessage = null,
  modeles = [],
  dansFenetre = false,
}: {
  projetId: string;
  // Texte de départ du projet, déjà complété avec ce que l'on sait du projet (type, diffuseur, dates…).
  sujetParDefaut?: string;
  corpsParDefaut?: string;
  // Dernier message envoyé pour ce projet : c'est lui qui s'ouvre (le texte du projet n'est qu'un repli).
  dernierMessage?: { sujet: string; corps: string; envoyeLe: string } | null;
  // Messages déjà envoyés par l'équipe, réutilisables.
  modeles?: ModeleEnvoiAgent[];
  liens: LienAgentEnvoi[];
  // Rôles ouverts aux agents qui ont un PDF dans leur calibrage, et nombre total de rôles ouverts.
  pdfRoles?: PdfRoleAgent[];
  nbRolesOuverts?: number;
  // Affiché dans une fenêtre : pas de cadre ni de titre en double.
  dansFenetre?: boolean;
}) {
  const Wrapper = dansFenetre ? "div" : Card;
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const { confirmer, fenetre } = useConfirmation();
  const [coches, setCoches] = useState<Set<string>>(new Set());
  const [ajoutes, setAjoutes] = useState<Ajoute[]>([]);
  const [recherche, setRecherche] = useState("");
  const [sujet, setSujet] = useState(dernierMessage?.sujet ?? sujetParDefaut);
  const [corps, setCorps] = useState(dernierMessage?.corps ?? corpsParDefaut);
  const [modeleId, setModeleId] = useState("");
  const [repliques, setRepliques] = useState(false);
  // Décochée par défaut : ces PDF sont des extraits de scénario, ils ne partent chez les agents que si on le décide.
  const [joindrePdf, setJoindrePdf] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [resultats, setResultats] = useState<ResultatEnvoiAgent[] | null>(null);

  const envoyables = liens.filter((l) => l.actif && l.email);
  const dejaLiesBase = new Set(liens.map((l) => l.baseId).filter(Boolean));
  const ajoutesUtiles = ajoutes.filter((a) => !dejaLiesBase.has(a.baseId));
  const total = coches.size + ajoutesUtiles.filter((a) => a.email).length;

  function basculer(id: string) {
    setCoches((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function ajouterDepuisBase(a: { id: string; nom: string; agence: string | null; email: string | null }) {
    setRecherche("");
    const lien = liens.find((l) => l.baseId === a.id);
    if (lien) {
      // Déjà un lien sur ce projet : on le coche simplement.
      if (lien.actif && lien.email) setCoches((prev) => new Set(prev).add(lien.id));
      return;
    }
    setAjoutes((prev) => (prev.some((x) => x.baseId === a.id) ? prev : [...prev, { baseId: a.id, nom: a.nom, agence: a.agence, email: a.email }]));
  }

  async function envoyer() {
    setErreur(null);
    setResultats(null);
    const cibles = [
      ...Array.from(coches).map((lienId) => ({ lienId })),
      ...ajoutesUtiles.filter((a) => a.email).map((a) => ({ baseId: a.baseId })),
    ];
    const noms = [
      ...liens.filter((l) => coches.has(l.id)).map((l) => l.nom),
      ...ajoutesUtiles.filter((a) => a.email).map((a) => a.nom),
    ];
    if (cibles.length === 0) return;
    const nbPdf = joindrePdf ? pdfRoles.length : 0;
    if (
      !(await confirmer({
        titre: `Envoyer le lien par email à ${cibles.length} agent${cibles.length > 1 ? "s" : ""} ?`,
        detail: (
          <div className="flex flex-col gap-2">
            <p className="whitespace-pre-line">{noms.join("\n")}</p>
            {nbPdf > 0 && <p>Avec {nbPdf} PDF en pièce jointe.</p>}
          </div>
        ),
        bouton: "Oui, envoyer",
        reversible: true,
      }))
    )
      return;
    startTransition(async () => {
      const res = await envoyerLiensAgents(projetId, cibles, sujet, corps, repliques, joindrePdf);
      if (res.error) return setErreur(res.error);
      const liste = res.resultats ?? [];
      setResultats(liste);
      // Les agents bien envoyés sortent de la sélection.
      const ok = new Set(liste.filter((r) => r.ok).map((r) => r.nom));
      setCoches((prev) => new Set(Array.from(prev).filter((id) => !ok.has(liens.find((l) => l.id === id)?.nom ?? ""))));
      setAjoutes((prev) => prev.filter((a) => !ok.has(a.nom)));
      router.refresh();
    });
  }

  return (
    <Wrapper className={dansFenetre ? "flex flex-col gap-3" : "flex flex-col gap-3 p-4"}>
      {fenetre}
      <div>
        {!dansFenetre && <h3 className="text-base font-semibold">✉️ Envoyer les liens par email</h3>}
        <p className="text-xs text-text-muted">
          Coche les agents de ce projet, ajoute-en d&apos;autres depuis ta base, et chacun reçoit son lien personnel.
        </p>
      </div>

      {liens.length > 0 && (
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium">Agents de ce projet</span>
            <button
              type="button"
              className="rounded-full border-2 border-border-strong px-3 py-0.5 text-xs font-semibold hover:border-coral"
              onClick={() => setCoches(coches.size === envoyables.length ? new Set() : new Set(envoyables.map((l) => l.id)))}
              disabled={envoyables.length === 0}
            >
              {coches.size === envoyables.length && envoyables.length > 0 ? "Tout décocher" : `Tout cocher (${envoyables.length})`}
            </button>
          </div>
          {liens.map((l) => {
            const bloque = !l.actif || !l.email;
            return (
              <label key={l.id} className={cn("flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-ink-raised-2", bloque && "opacity-50")}>
                <input type="checkbox" className="accent-coral" disabled={bloque} checked={coches.has(l.id)} onChange={() => basculer(l.id)} />
                <span className="font-medium">{l.nom}</span>
                {l.agence && <span className="text-text-muted">{l.agence}</span>}
                <span className="text-xs text-text-muted">
                  {!l.actif ? "lien coupé" : !l.email ? "pas d'email" : l.email}
                </span>
                {l.dernierEnvoi && (
                  <span className="ml-auto text-xs text-text-muted">envoyé le {new Date(l.dernierEnvoi).toLocaleDateString("fr-FR")}</span>
                )}
              </label>
            );
          })}
        </div>
      )}

      <div className="flex flex-col gap-1">
        <span className="text-sm font-medium">Ajouter un agent de ta base</span>
        <AgentNomInput
          value={recherche}
          onChange={setRecherche}
          onSelect={ajouterDepuisBase}
          placeholder="Tape un nom pour chercher"
          className="w-full rounded-xl border border-border bg-ink px-3.5 py-2.5 text-sm text-text placeholder:text-text-muted/60 outline-none transition-colors focus:border-coral"
        />
        {ajoutesUtiles.map((a) => (
          <div key={a.baseId} className="flex items-center gap-2 rounded-lg bg-ink-raised-2 px-2 py-1.5 text-sm">
            <span className="font-medium">{a.nom}</span>
            {a.agence && <span className="text-text-muted">{a.agence}</span>}
            <span className="text-xs text-text-muted">{a.email ?? "pas d'email : ne recevra rien"}</span>
            <button
              type="button"
              onClick={() => setAjoutes((prev) => prev.filter((x) => x.baseId !== a.baseId))}
              className="ml-auto text-xs font-semibold text-text-muted hover:text-danger"
              aria-label={`Retirer ${a.nom}`}
            >
              ✕ Retirer
            </button>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-2 rounded-lg border border-border-strong px-3 py-2">
        <p className="text-xs text-text-muted">
          {dernierMessage
            ? `Ce message est le dernier envoyé pour ce projet (${new Date(dernierMessage.envoyeLe).toLocaleString("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}). Chaque envoi est gardé comme modèle.`
            : "Chaque envoi est gardé comme modèle : le prochain message repartira du dernier envoyé."}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {modeles.length > 0 && (
            <>
              <SelectMenu
                aria-label="Réutiliser un message déjà envoyé"
                value={modeleId}
                onChange={(e) => {
                  const m = modeles.find((x) => x.id === e.target.value);
                  setModeleId(e.target.value);
                  if (m) {
                    setSujet(m.sujet);
                    setCorps(m.corps);
                  }
                }}
                className="max-w-full rounded-xl border-2 border-border-strong bg-ink px-3 py-1.5 text-sm font-semibold"
              >
                <option value="">Réutiliser un message déjà envoyé…</option>
                {modeles.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nom}
                  </option>
                ))}
              </SelectMenu>
              {modeleId && (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={pending}
                  onClick={async () => {
                    const m = modeles.find((x) => x.id === modeleId);
                    if (
                      !m ||
                      !(await confirmer({
                        titre: `Retirer « ${m.nom} » de la liste des messages réutilisables ?`,
                        detail: "Les mails déjà envoyés ne changent pas.",
                        bouton: "Oui, retirer",
                      }))
                    )
                      return;
                    startTransition(async () => {
                      const res = await supprimerModeleAgent(m.id);
                      if (res.error) setErreur(res.error);
                      else {
                        setModeleId("");
                        router.refresh();
                      }
                    });
                  }}
                >
                  Retirer ce modèle
                </Button>
              )}
            </>
          )}
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setModeleId("");
              setSujet(sujetParDefaut);
              setCorps(corpsParDefaut);
            }}
          >
            ↺ Texte du projet
          </Button>
        </div>
      </div>
      <Input value={sujet} onChange={(e) => setSujet(e.target.value)} aria-label="Objet du mail" />
      <Textarea value={corps} onChange={(e) => setCorps(e.target.value)} rows={16} aria-label="Message" />
      <p className="-mt-1 text-xs text-text-muted">
        {"{agent}"}, {"{projet}"}, {"{lien}"} et {"{signature}"} sont remplacés pour chaque agent.
      </p>
      {pdfRoles.length > 0 ? (
        <div className="flex flex-col gap-1.5 rounded-lg border border-border-strong px-3 py-2">
          <label className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" checked={joindrePdf} onChange={(e) => setJoindrePdf(e.target.checked)} className="accent-coral" />
            Joindre les PDF des rôles ouverts aux agents ({pdfRoles.length})
          </label>
          {!joindrePdf && (
            <p className="text-xs text-text-muted">Coche la case pour joindre ces extraits de scénario au mail ; sinon seul le lien part.</p>
          )}
          <ul className={cn("flex flex-col gap-1", !joindrePdf && "opacity-50")}>
            {pdfRoles.map((p) => (
              <li key={p.roleId} className="flex flex-wrap items-center gap-2 text-xs">
                <span>📎 {p.fichier}</span>
                <span className="text-text-muted">rôle « {p.nom} »</span>
                <BoutonApercuPdf source={{ url: `/casting/roles/${p.roleId}/pdf` }} titre={p.fichier} />
              </li>
            ))}
          </ul>
          {nbRolesOuverts > pdfRoles.length && (
            <p className="text-xs text-text-muted">
              {nbRolesOuverts - pdfRoles.length} autre{nbRolesOuverts - pdfRoles.length > 1 ? "s" : ""} rôle{nbRolesOuverts - pdfRoles.length > 1 ? "s" : ""} ouvert{nbRolesOuverts - pdfRoles.length > 1 ? "s" : ""} sans PDF : rien à joindre pour {nbRolesOuverts - pdfRoles.length > 1 ? "eux" : "lui"}.
            </p>
          )}
        </div>
      ) : (
        <p className="text-xs text-text-muted">
          Aucun PDF dans les rôles ouverts aux agents. Tu peux en charger plusieurs d&apos;un coup depuis Casting (« 📎 Charger des PDF ») : ils partiront alors avec ce mail.
        </p>
      )}
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={repliques} onChange={(e) => setRepliques(e.target.checked)} className="accent-coral" />
        Les liens créés à cet envoi montrent aussi les répliques d&apos;essai
      </label>

      {erreur && <p className="text-sm text-danger">{erreur}</p>}
      <div>
        <Button type="button" onClick={envoyer} disabled={pending || total === 0}>
          {pending ? "Envoi en cours…" : total === 0 ? "Choisis au moins un agent" : `Envoyer à ${total} agent${total > 1 ? "s" : ""}`}
        </Button>
      </div>

      {resultats && (
        <ul className="flex flex-col gap-1 text-sm">
          {resultats.map((r, i) => (
            <li key={i} className={r.ok ? "text-turquoise" : "text-danger"}>
              {r.ok ? "✓" : "✕"} {r.nom} — {r.message}
            </li>
          ))}
        </ul>
      )}
    </Wrapper>
  );
}
