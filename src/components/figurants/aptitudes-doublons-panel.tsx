"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { fusionnerVariantesAptitude } from "@/lib/figurants/aptitudes-fusion";
import type { CleAptitude, GroupeDoublons } from "@/lib/figurants/aptitudes";

export type DoublonsAptitudesParChamp = { cle: CleAptitude; label: string; groupes: GroupeDoublons[] }[];

// « Orthographes à harmoniser » (Base Profils, accès complet) : langues, sports et aptitudes écrits de plusieurs façons
// (« Français », « francais », « Fancais »). Pour chaque groupe, on choisit l'orthographe à garder et les variantes à
// remplacer, puis « Fusionner » corrige tous les profils concernés.
export function AptitudesDoublonsPanel({ champs }: { champs: DoublonsAptitudesParChamp }) {
  const [open, setOpen] = useState(false);
  const total = champs.reduce((n, c) => n + c.groupes.length, 0);
  if (total === 0) return null;

  return (
    <Card className="flex flex-col gap-3">
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex items-center justify-between text-left">
        <span className="text-sm font-semibold">
          🧹 {total} orthographe{total > 1 ? "s" : ""} à harmoniser dans les langues, sports et aptitudes
        </span>
        <span className="text-text-muted">{open ? "▲" : "▼"}</span>
      </button>
      {open && (
        <div className="flex flex-col gap-4">
          <p className="text-xs text-text-muted">
            Ces valeurs ne diffèrent que par les accents, les majuscules ou une faute de frappe. Vérifie l&apos;orthographe à
            garder, décoche ce qui n&apos;est pas un doublon, puis fusionne : tous les profils concernés sont corrigés.
          </p>
          {champs
            .filter((c) => c.groupes.length > 0)
            .map((c) => (
              <section key={c.cle} className="flex flex-col gap-2" aria-label={c.label}>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-text-muted">{c.label}</h3>
                {c.groupes.map((g) => (
                  <GroupeFusion key={`${c.cle}-${g.valeurs.map((v) => v.valeur).join("|")}`} cle={c.cle} groupe={g} />
                ))}
              </section>
            ))}
        </div>
      )}
    </Card>
  );
}

function GroupeFusion({ cle, groupe }: { cle: CleAptitude; groupe: GroupeDoublons }) {
  const router = useRouter();
  const [retenue, setRetenue] = useState(groupe.proposee);
  const [cochees, setCochees] = useState<Set<string>>(new Set(groupe.valeurs.map((v) => v.valeur)));
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const aRemplacer = groupe.valeurs.filter((v) => cochees.has(v.valeur) && v.valeur !== retenue.trim());
  const nbProfils = aRemplacer.reduce((n, v) => n + v.nombre, 0);

  function basculer(valeur: string) {
    setCochees((s) => {
      const n = new Set(s);
      if (n.has(valeur)) n.delete(valeur);
      else n.add(valeur);
      return n;
    });
  }

  function fusionner() {
    setMessage(null);
    startTransition(async () => {
      const res = await fusionnerVariantesAptitude(
        cle,
        aRemplacer.map((v) => v.valeur),
        retenue
      );
      if (res.error) {
        setMessage({ ok: false, texte: res.error });
        return;
      }
      setMessage({ ok: true, texte: `${res.profils ?? 0} profil${(res.profils ?? 0) > 1 ? "s" : ""} corrigé${(res.profils ?? 0) > 1 ? "s" : ""}.` });
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-border bg-ink px-4 py-3">
      <ul className="flex flex-wrap gap-x-4 gap-y-1.5">
        {groupe.valeurs.map((v) => (
          <li key={v.valeur}>
            <label className="flex items-center gap-1.5 text-sm">
              <input type="checkbox" checked={cochees.has(v.valeur)} onChange={() => basculer(v.valeur)} className="accent-coral" />
              <span>{v.valeur}</span>
              <span className="text-xs text-text-muted">
                ({v.nombre} profil{v.nombre > 1 ? "s" : ""})
              </span>
            </label>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-text-muted">Garder l&apos;orthographe :</span>
        <div className="w-48">
          <Input
            value={retenue}
            onChange={(e) => setRetenue(e.target.value)}
            maxLength={60}
            aria-label="Orthographe à garder"
            className="py-1 text-sm"
          />
        </div>
        <Button type="button" variant="secondary" taille="petit" disabled={pending || aRemplacer.length === 0 || !retenue.trim()} onClick={fusionner}>
          {pending ? "Fusion…" : aRemplacer.length === 0 ? "Rien à fusionner" : `Fusionner (${nbProfils} profil${nbProfils > 1 ? "s" : ""})`}
        </Button>
        {message && <span className={message.ok ? "text-xs text-text-muted" : "text-xs text-danger"}>{message.texte}</span>}
      </div>
    </div>
  );
}
