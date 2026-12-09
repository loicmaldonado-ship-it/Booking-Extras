"use client";

import Image from "next/image";
import { profilsDeLAgent, type ProfilDeLAgent } from "@/lib/agents/profils-actions";
import { nomComplet } from "@/lib/noms";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { ContactIcons } from "@/components/ui/contact-icons";
import { createAgent, deleteAgent, updateAgent } from "@/lib/agents/actions";
import { apercuSiteAgent, type ApercuSite } from "@/lib/agents/apercu-site";
import type { Agent } from "@/lib/agents/types";

// Répertoire des agents (Casting → 🤝 Agents → 📒 Répertoire des agents), pour toute l'équipe. Un seul endroit pour
// retrouver un agent, corriger ses coordonnées et noter son assistant·e (en copie des mails Casting).
// Les agents saisis sur une fiche ou au Casting y arrivent tout seuls.

type Filtre = "tous" | "assistant" | "sans_email";

const sansAccent = (v: string | null | undefined) =>
  (v ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

function premiereLettre(nom: string) {
  const l = sansAccent(nom).trim().charAt(0).toUpperCase();
  return /[A-Z]/.test(l) ? l : "#";
}

type Valeurs = {
  nom: string;
  agence: string;
  email: string;
  telephone: string;
  site_web: string;
  assistant_nom: string;
  assistant_email: string;
  assistant_telephone: string;
};

const vide: Valeurs = { nom: "", agence: "", email: "", telephone: "", site_web: "", assistant_nom: "", assistant_email: "", assistant_telephone: "" };

function valeursDe(a: Agent): Valeurs {
  return {
    nom: a.nom,
    agence: a.agence ?? "",
    email: a.email ?? "",
    telephone: a.telephone ?? "",
    site_web: a.site_web ?? "",
    assistant_nom: a.assistant_nom ?? "",
    assistant_email: a.assistant_email ?? "",
    assistant_telephone: a.assistant_telephone ?? "",
  };
}

function versFormData(v: Valeurs) {
  const fd = new FormData();
  for (const [k, val] of Object.entries(v)) fd.set(k, val);
  return fd;
}

// Formulaire en deux blocs nommés : l'agent, puis son assistant·e (facultatif).
function FormulaireAgent({
  initial,
  libelleValider,
  onValider,
  onAnnuler,
}: {
  initial: Valeurs;
  libelleValider: string;
  onValider: (v: Valeurs) => Promise<string | null>;
  onAnnuler: () => void;
}) {
  const [v, setV] = useState(initial);
  const [erreur, setErreur] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const champ = (cle: keyof Valeurs) => ({ value: v[cle], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [cle]: e.target.value }) });

  return (
    <form
      className="flex flex-col gap-4 rounded-xl border-2 border-border-strong bg-ink p-4"
      onSubmit={(e) => {
        e.preventDefault();
        setErreur(null);
        startTransition(async () => {
          const res = await onValider(v);
          if (res) setErreur(res);
        });
      }}
    >
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-sm font-semibold">Agent</legend>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Nom" required>
            <Input {...champ("nom")} required autoFocus />
          </Field>
          <Field label="Agence">
            <Input {...champ("agence")} />
          </Field>
          <Field label="Email">
            <Input type="email" {...champ("email")} />
          </Field>
          <Field label="Téléphone">
            <Input type="tel" {...champ("telephone")} />
          </Field>
          <Field label="Site de l'agence">
            <Input type="text" inputMode="url" placeholder="ex. agence-artistique.fr" {...champ("site_web")} />
          </Field>
        </div>
      </fieldset>
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-sm font-semibold">Assistant·e (facultatif)</legend>
        <p className="-mt-1 text-xs text-text-muted">Son email est mis en copie des mails du Casting, avec l&apos;agent. Jamais des envois Booking.</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field label="Nom">
            <Input {...champ("assistant_nom")} />
          </Field>
          <Field label="Email">
            <Input type="email" {...champ("assistant_email")} />
          </Field>
          <Field label="Téléphone">
            <Input type="tel" {...champ("assistant_telephone")} />
          </Field>
        </div>
      </fieldset>
      {erreur && (
        <p role="alert" className="text-sm font-medium text-danger">
          {erreur}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="secondary" disabled={pending} onClick={onAnnuler}>
          Annuler
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? "Enregistrement…" : libelleValider}
        </Button>
      </div>
    </form>
  );
}

// « 👥 Ses profils » : les fiches rattachées à cet agent, avec photo, chargées au clic.
function ProfilsAgent({ agentId }: { agentId: string }) {
  const [ouvert, setOuvert] = useState(false);
  const [res, setRes] = useState<{ error?: string; profils?: ProfilDeLAgent[]; tronque?: boolean } | null>(null);
  const [pending, startTransition] = useTransition();

  function basculer() {
    const suivant = !ouvert;
    setOuvert(suivant);
    if (suivant && !res) startTransition(async () => setRes(await profilsDeLAgent(agentId)));
  }

  return (
    <div className="flex flex-col gap-2">
      <Button type="button" variant="secondary" taille="petit" className="self-start" aria-expanded={ouvert} onClick={basculer}>
        {ouvert ? "▾" : "▸"} 👥 Ses profils{res?.profils ? ` (${res.profils.length}${res.tronque ? "+" : ""})` : ""}
      </Button>
      {ouvert && pending && <p className="text-sm text-text-muted">Chargement des profils…</p>}
      {ouvert && res?.error && (
        <p role="alert" className="text-sm font-medium text-danger">
          {res.error}
        </p>
      )}
      {ouvert && res?.profils && res.profils.length === 0 && (
        <p className="text-sm text-text-muted">Aucune fiche rattachée à cet agent pour l&apos;instant.</p>
      )}
      {ouvert && res?.profils && res.profils.length > 0 && (
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5 md:grid-cols-6">
          {res.profils.map((p) => (
            <li key={p.id}>
              <a href={`/figurants/${p.id}`} className="flex flex-col gap-1 rounded-lg border border-border-strong p-1.5 text-center text-xs font-medium hover:border-text">
                {p.photo ? (
                  <span className="relative block aspect-[3/4] w-full overflow-hidden rounded">
                    <Image src={p.photo} alt="" fill sizes="120px" className="object-cover" />
                  </span>
                ) : (
                  <span className="flex aspect-[3/4] w-full items-center justify-center rounded bg-ink text-text-muted">Sans photo</span>
                )}
                <span className="line-clamp-2">{nomComplet(p)}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
      {ouvert && res?.tronque && <p className="text-xs text-text-muted">Les 200 premiers seulement.</p>}
    </div>
  );
}

function FicheAgent({ agent, peutModifier, peutSupprimer }: { agent: Agent; peutModifier: boolean; peutSupprimer: boolean }) {
  const router = useRouter();
  const [edition, setEdition] = useState(false);
  const [confirmeSuppression, setConfirmeSuppression] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (edition) {
    return (
      <FormulaireAgent
        initial={valeursDe(agent)}
        libelleValider="Enregistrer"
        onAnnuler={() => setEdition(false)}
        onValider={async (v) => {
          const res = await updateAgent(agent.id, versFormData(v));
          if (res?.error) return res.error;
          setEdition(false);
          router.refresh();
          return null;
        }}
      />
    );
  }

  return (
    <li className="flex flex-col gap-2 rounded-xl border border-border-strong bg-ink-raised px-4 py-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-base font-semibold">{agent.nom}</p>
          <p className="text-sm text-text-muted">{agent.agence || "Agence non renseignée"}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {peutModifier && (
            <Button type="button" variant="secondary" taille="petit" onClick={() => setEdition(true)}>
              Modifier
            </Button>
          )}
          {peutSupprimer && !confirmeSuppression && (
            <Button type="button" variant="ghostDanger" taille="petit" onClick={() => setConfirmeSuppression(true)}>
              Supprimer
            </Button>
          )}
        </div>
      </div>

      <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs font-semibold uppercase tracking-wide text-text-muted">Contact</dt>
          <dd className="flex flex-col gap-0.5">
            {agent.email ? <span className="break-all">{agent.email}</span> : <span className="font-medium">⚠️ Pas d&apos;email : ne peut pas être mis en copie</span>}
            {agent.telephone && <span>{agent.telephone}</span>}
            {(agent.email || agent.telephone) && <ContactIcons telephone={agent.telephone} email={agent.email} variant="inline" />}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-semibold uppercase tracking-wide text-text-muted">Assistant·e</dt>
          <dd className="flex flex-col gap-0.5">
            {agent.assistant_nom || agent.assistant_email || agent.assistant_telephone ? (
              <>
                <span className="font-medium">{agent.assistant_nom || "Sans nom"}</span>
                {agent.assistant_email ? <span className="break-all">{agent.assistant_email} · en copie</span> : <span>Pas d&apos;email : pas en copie</span>}
                {agent.assistant_telephone && <span>{agent.assistant_telephone}</span>}
              </>
            ) : !peutModifier ? (
              <span className="text-text-muted">Aucun·e</span>
            ) : (
              <button type="button" onClick={() => setEdition(true)} className="w-fit text-left underline underline-offset-2">
                + Ajouter un·e assistant·e
              </button>
            )}
          </dd>
        </div>
      </dl>

      {agent.site_web && <ApercuSiteAgence url={agent.site_web} />}

      <ProfilsAgent agentId={agent.id} />

      {confirmeSuppression && (
        <div role="alertdialog" className="flex flex-wrap items-center gap-2 rounded-lg border-2 border-danger px-3 py-2 text-sm">
          <span className="font-medium">Supprimer « {agent.nom} » du répertoire de ton équipe ? Les fiches gardent leurs coordonnées.</span>
          <Button
            type="button"
            variant="ghostDanger"
            taille="petit"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const res = await deleteAgent(agent.id);
                if (res?.error) setErreur(res.error);
                else router.refresh();
              })
            }
          >
            {pending ? "…" : "Oui, supprimer"}
          </Button>
          <Button type="button" variant="secondary" taille="petit" disabled={pending} onClick={() => setConfirmeSuppression(false)}>
            Non
          </Button>
        </div>
      )}
      {erreur && (
        <p role="alert" className="text-sm font-medium text-danger">
          {erreur}
        </p>
      )}
    </li>
  );
}

export function RepertoireAgents({ agents, peutModifier, peutSupprimer }: { agents: Agent[]; peutModifier: boolean; peutSupprimer: boolean }) {
  const router = useRouter();
  const [recherche, setRecherche] = useState("");
  const [filtre, setFiltre] = useState<Filtre>("tous");
  const [nouveau, setNouveau] = useState(false);
  // Rangement : par agence (tous les agents de Cineart ensemble…) ou par nom (A-Z).
  const [rangement, setRangement] = useState<"agence" | "nom">("agence");

  const nbAssistant = agents.filter((a) => a.assistant_email).length;
  const nbSansEmail = agents.filter((a) => !a.email).length;

  const groupes = useMemo(() => {
    const q = sansAccent(recherche).trim();
    const liste = agents
      .filter((a) => (filtre === "assistant" ? !!a.assistant_email : filtre === "sans_email" ? !a.email : true))
      .filter(
        (a) =>
          !q ||
          [a.nom, a.agence, a.email, a.assistant_nom, a.assistant_email].some((v) => sansAccent(v).includes(q))
      )
      .sort((a, b) => a.nom.localeCompare(b.nom, "fr", { sensitivity: "base" }));
    if (rangement === "nom") {
      const parLettre = new Map<string, Agent[]>();
      for (const a of liste) parLettre.set(premiereLettre(a.nom), [...(parLettre.get(premiereLettre(a.nom)) ?? []), a]);
      return Array.from(parLettre.entries());
    }
    // Même agence malgré majuscules, accents ou espaces (« CINEART », « Cinéart ») : un seul groupe.
    const parAgence = new Map<string, { titre: string; liste: Agent[] }>();
    for (const a of liste) {
      const titre = a.agence?.trim() || "";
      const cle = sansAccent(titre).replace(/\s+/g, " ");
      const g = parAgence.get(cle) ?? { titre: titre || "Sans agence", liste: [] };
      g.liste.push(a);
      parAgence.set(cle, g);
    }
    return Array.from(parAgence.entries())
      .sort(([ca, a], [cb, b]) => (ca === "" ? 1 : cb === "" ? -1 : a.titre.localeCompare(b.titre, "fr", { sensitivity: "base" })))
      .map(([, g]) => [`${g.titre} (${g.liste.length})`, g.liste] as [string, Agent[]]);
  }, [agents, recherche, filtre, rangement]);
  const nbAffiches = groupes.reduce((n, [, l]) => n + l.length, 0);

  const pastille = (valeur: Filtre, libelle: string) => (
    <button
      type="button"
      aria-pressed={filtre === valeur}
      onClick={() => setFiltre(valeur)}
      className={`rounded-full border-2 px-3 py-1 text-sm font-medium ${filtre === valeur ? "border-text bg-text text-ink" : "border-border-strong"}`}
    >
      {filtre === valeur ? "✓ " : ""}
      {libelle}
    </button>
  );

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-text-muted">
        Le répertoire de ton équipe : personne d&apos;autre sur le site ne le voit. Un agent saisi sur une fiche ou au Casting
        arrive ici tout seul.
      </p>

      {!peutModifier ? (
        <p className="text-sm font-medium">Consultation seulement : l&apos;ajout et la modification sont réservés à ton équipe.</p>
      ) : nouveau ? (
        <FormulaireAgent
          initial={vide}
          libelleValider="Ajouter l'agent"
          onAnnuler={() => setNouveau(false)}
          onValider={async (v) => {
            const res = await createAgent(undefined, versFormData(v));
            if (res?.error) return res.error;
            setNouveau(false);
            router.refresh();
            return null;
          }}
        />
      ) : (
        <div>
          <Button type="button" onClick={() => setNouveau(true)}>
            + Ajouter un agent
          </Button>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <Input
          type="search"
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
          placeholder="Chercher un nom, une agence, un email, un·e assistant·e…"
          aria-label="Chercher dans le répertoire des agents"
        />
        <div className="flex flex-wrap gap-2">
          {pastille("tous", `Tous (${agents.length})`)}
          {pastille("assistant", `Avec assistant·e (${nbAssistant})`)}
          {pastille("sans_email", `Sans email (${nbSansEmail})`)}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-semibold">Ranger par :</span>
          {(
            [
              ["agence", "🏢 Agence"],
              ["nom", "🔤 Nom (A-Z)"],
            ] as const
          ).map(([valeur, libelle]) => (
            <button
              key={valeur}
              type="button"
              aria-pressed={rangement === valeur}
              onClick={() => setRangement(valeur)}
              className={`rounded-full border-2 px-3 py-1 font-medium ${rangement === valeur ? "border-text bg-text text-ink" : "border-border-strong"}`}
            >
              {rangement === valeur ? "✓ " : ""}
              {libelle}
            </button>
          ))}
        </div>
      </div>

      {nbAffiches === 0 ? (
        <p className="text-sm text-text-muted">{agents.length === 0 ? "Aucun agent pour l'instant." : "Aucun agent ne correspond."}</p>
      ) : (
        <div className="flex flex-col gap-4">
          {groupes.map(([lettre, liste]) => (
            <section key={lettre} aria-label={rangement === "agence" ? `Agence ${lettre}` : `Lettre ${lettre}`} className="flex flex-col gap-2">
              <h3 className="border-b-2 border-border-strong pb-1 text-sm font-bold">{lettre}</h3>
              <ul className="flex flex-col gap-2">
                {liste.map((a) => (
                  <FicheAgent key={a.id} agent={a} peutModifier={peutModifier} peutSupprimer={peutSupprimer} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

// « 🌐 Aperçu du site » : titre, présentation et image du site de l'agence, chargés au clic.
function ApercuSiteAgence({ url }: { url: string }) {
  const [apercu, setApercu] = useState<ApercuSite | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [ouvert, setOuvert] = useState(false);
  const [pending, startTransition] = useTransition();
  const hote = (() => {
    try {
      return new URL(url).hostname.replace(/^www\./, "");
    } catch {
      return url;
    }
  })();

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-xs font-semibold uppercase tracking-wide text-text-muted">Site</span>
        <a href={url} target="_blank" rel="noopener noreferrer" className="break-all underline underline-offset-2">
          {hote} ↗
        </a>
        <Button
          type="button"
          variant="secondary"
          taille="petit"
          disabled={pending}
          onClick={() => {
            if (ouvert) return setOuvert(false);
            setOuvert(true);
            if (apercu || erreur) return;
            startTransition(async () => {
              const res = await apercuSiteAgent(url);
              if (res.error || !res.apercu) setErreur(res.error ?? "Aperçu impossible.");
              else setApercu(res.apercu);
            });
          }}
        >
          {pending ? "Chargement…" : ouvert ? "Masquer l'aperçu" : "🌐 Aperçu du site"}
        </Button>
      </div>
      {ouvert && !pending && erreur && (
        <p className="text-sm">
          Aperçu impossible ({erreur}).{" "}
          <a href={url} target="_blank" rel="noopener noreferrer" className="underline">
            Ouvrir le site ↗
          </a>
        </p>
      )}
      {ouvert && apercu && (
        <a
          href={apercu.url}
          target="_blank"
          rel="noopener noreferrer"
          className="flex flex-col overflow-hidden rounded-lg border-2 border-border-strong sm:flex-row"
        >
          {apercu.image && (
            // eslint-disable-next-line @next/next/no-img-element -- image du site lue par le serveur (data:), pas une image du site
            <img src={apercu.image} alt="" className="h-40 w-full object-cover sm:h-auto sm:w-48" />
          )}
          <span className="flex flex-col gap-1 p-3 text-sm">
            <span className="font-semibold">{apercu.titre || hote}</span>
            {apercu.description && <span className="text-text-muted">{apercu.description}</span>}
            <span className="font-medium underline">Ouvrir le site ↗</span>
          </span>
        </a>
      )}
    </div>
  );
}
