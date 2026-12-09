"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { SelectMenu } from "@/components/ui/menu-choix";
import { ajouterProfilsParLiens, type ResultatAjoutLien } from "@/lib/casting/agents-actions";

type Role = { id: string; nom: string; categorie_cachet: "role" | "silhouette" | "doublure" };
const GROUPES: [Role["categorie_cachet"], string][] = [["role", "Rôles"], ["silhouette", "Silhouettes (figu)"], ["doublure", "Doublures"]];
const champ = "rounded-lg border border-border-strong bg-ink px-3 py-2 text-sm";

// Un agent propose des gens à l'oral : coller les liens de leurs pages sur le site de l'agence.
export function AjoutProfilsLienAgence({
  projetId,
  agents,
  roles,
}: {
  projetId: string;
  agents: { id: string; nom: string; agence: string | null }[];
  roles: Role[];
}) {
  const router = useRouter();
  const [agentId, setAgentId] = useState("");
  const [roleId, setRoleId] = useState("");
  const [liens, setLiens] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [resultats, setResultats] = useState<ResultatAjoutLien[] | null>(null);
  const [pending, startTransition] = useTransition();

  function ajouter() {
    setErreur(null);
    setResultats(null);
    startTransition(async () => {
      const r = await ajouterProfilsParLiens(projetId, agentId, roleId, liens);
      if (r.error) return setErreur(r.error);
      setResultats(r.resultats ?? []);
      if (r.resultats?.every((x) => x.ok)) setLiens("");
      router.refresh();
    });
  }

  const agentsTries = [...agents].sort((a, b) => a.nom.localeCompare(b.nom, "fr", { sensitivity: "base" }));

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-text-muted">
        Un agent t&apos;a proposé des gens à l&apos;oral ? Colle les liens de leurs pages sur le site de l&apos;agence : chaque
        personne arrive dans « Propositions à traiter », au nom de cet agent, avec son nom et ses photos, à retenir ou refuser comme d&apos;habitude.
      </p>
      {agents.length === 0 ? (
        <p className="text-sm font-medium">Ajoute d&apos;abord l&apos;agent à ce projet avec « ➕ Nouvel agent ».</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-3">
            <label className="flex flex-col gap-1 text-sm font-semibold">
              Agent
              <SelectMenu value={agentId} onChange={(e) => setAgentId(e.target.value)} disabled={pending} className={`w-60 ${champ}`}>
                <option value="" disabled>
                  Choisir l&apos;agent
                </option>
                {agentsTries.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nom}
                    {a.agence ? ` (${a.agence})` : ""}
                  </option>
                ))}
              </SelectMenu>
            </label>
            <label className="flex flex-col gap-1 text-sm font-semibold">
              Rôle
              <SelectMenu value={roleId} onChange={(e) => setRoleId(e.target.value)} disabled={pending} className={`w-60 ${champ}`}>
                <option value="" disabled>
                  Choisir le rôle
                </option>
                {GROUPES.map(([cat, label]) => {
                  const groupe = roles.filter((r) => r.categorie_cachet === cat).sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
                  return groupe.length === 0 ? null : (
                    <optgroup key={cat} label={label}>
                      {groupe.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.nom}
                        </option>
                      ))}
                    </optgroup>
                  );
                })}
              </SelectMenu>
            </label>
          </div>
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Liens des pages (un par ligne, 10 au plus)
            <textarea
              value={liens}
              onChange={(e) => setLiens(e.target.value)}
              disabled={pending}
              rows={5}
              placeholder={"https://www.agence.fr/comediens/prenom-nom\nhttps://www.agence.fr/comediens/autre-personne"}
              className={`${champ} font-normal`}
            />
          </label>
          <div>
            <Button type="button" onClick={ajouter} disabled={pending || !agentId || !roleId || !liens.trim()}>
              {pending ? "Lecture des pages…" : "Ajouter ces profils"}
            </Button>
          </div>
        </>
      )}
      {erreur && (
        <p role="alert" className="text-sm font-medium text-danger">
          {erreur}
        </p>
      )}
      {resultats && (
        <ul className="flex flex-col gap-1 text-sm">
          {resultats.map((r) => (
            <li key={r.lien}>
              {r.ok ? `✅ Ajouté·e : ${r.nom}` : `❌ Pas ajouté·e : ${r.message}`}
              <span className="block truncate text-xs text-text-muted">{r.lien}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
