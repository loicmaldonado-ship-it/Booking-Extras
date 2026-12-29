"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "@/components/ui/lien";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { useConfirmation } from "@/components/ui/confirmation";
import { cn } from "@/lib/cn";
import { ajouterAUneListe, renommerListe, retirerDeLaListe, supprimerListe } from "@/lib/figurants/listes-actions";
import { NOM_LISTE_MAX, type ListeProfils } from "@/lib/figurants/listes-regles";

const pluriel = (n: number, un: string, plusieurs: string) => `${n} ${n > 1 ? plusieurs : un}`;
const pastille = "rounded-full border-2 px-3 py-1.5 text-sm font-semibold transition-colors";
const eteinte = "border-border-strong bg-ink text-text hover:border-coral";
const allumee = "border-coral bg-coral text-ink";

// Listes de profils (29/12/2026) — rangée de la Base Profils : les listes de l'équipe, un clic ouvre la liste. Celle
// qui est ouverte est marquée « ✓ » ; dessous, son nom se change dans le champ et elle peut être supprimée.
export function RangeeListes({ listes, ouverteId, vue }: { listes: ListeProfils[]; ouverteId: string | null; vue: string | null }) {
  const router = useRouter();
  const { confirmer, fenetre } = useConfirmation();
  const ouverte = listes.find((l) => l.id === ouverteId) ?? null;
  const [nom, setNom] = useState(ouverte?.nom ?? "");
  const [info, setInfo] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();

  if (listes.length === 0) return null;
  const suffixe = vue ? `&vue=${vue}` : "";

  function renommer() {
    if (!ouverte || enCours || nom.trim() === ouverte.nom) return;
    setInfo(null);
    demarrer(async () => {
      const res = await renommerListe(ouverte.id, nom);
      if (res.error) {
        setInfo(`⚠️ ${res.error}`);
        setNom(ouverte.nom);
      } else if (res.nom) setNom(res.nom);
    });
  }

  async function supprimer() {
    if (!ouverte) return;
    const ok = await confirmer({
      titre: `Supprimer la liste « ${ouverte.nom} » ?`,
      detail: `La liste disparaît pour toute l'équipe. ${pluriel(ouverte.nombre, "profil y est rangé", "profils y sont rangés")} : leurs fiches ne sont pas touchées.`,
      bouton: "Oui, supprimer la liste",
    });
    if (!ok) return;
    demarrer(async () => {
      const res = await supprimerListe(ouverte.id);
      if (res.error) setInfo(`⚠️ ${res.error}`);
      else router.push(`/figurants${vue ? `?vue=${vue}` : ""}`);
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold text-text">⭐ Listes de l&apos;équipe :</span>
        {listes.map((l) => {
          const active = l.id === ouverteId;
          return (
            <Link
              key={l.id}
              href={active ? `/figurants${vue ? `?vue=${vue}` : ""}` : `/figurants?dans_liste=${l.id}${suffixe}`}
              aria-current={active ? "true" : undefined}
              title={active ? "Fermer cette liste" : `Ouvrir la liste ${l.nom}`}
              className={cn(pastille, active ? allumee : eteinte)}
            >
              {active ? "✓ " : ""}
              {l.nom} ({l.nombre})
            </Link>
          );
        })}
      </div>
      {ouverte && (
        <div className="flex flex-wrap items-end gap-2 rounded-xl border-2 border-border-strong bg-ink-raised px-3 py-2.5">
          <label className="flex w-full flex-col gap-1 text-sm font-semibold text-text sm:w-72">
            Nom de la liste
            <Input
              value={nom}
              maxLength={NOM_LISTE_MAX}
              onChange={(e) => setNom(e.target.value)}
              onBlur={renommer}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
              }}
            />
          </label>
          <span className="pb-2 text-sm text-text-muted">
            {pluriel(ouverte.nombre, "profil rangé", "profils rangés")}. Coche des profils pour les retirer de la liste.
          </span>
          <span className="flex-1" />
          <Button type="button" variant="ghostDanger" disabled={enCours} onClick={() => void supprimer()}>
            🗑 Supprimer la liste
          </Button>
        </div>
      )}
      {info && (
        <p role="alert" className="text-sm font-semibold text-text">
          {info}
        </p>
      )}
      {fenetre}
    </div>
  );
}

// Contenu de la fenêtre « ⭐ Ranger dans une liste » : une liste existante d'un clic, ou une nouvelle en tapant son nom.
export function RangerDansUneListe({ listes, figurantIds, onDone }: { listes: ListeProfils[]; figurantIds: string[]; onDone?: () => void }) {
  const [nom, setNom] = useState("");
  const [info, setInfo] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();

  function ranger(cible: { listeId?: string; nom?: string }) {
    if (enCours) return;
    setErreur(null);
    setInfo(null);
    demarrer(async () => {
      const res = await ajouterAUneListe(cible, figurantIds);
      if (res.error) {
        setErreur(res.error);
        return;
      }
      const deja = res.dejaLa ?? 0;
      setInfo(
        `✓ ${pluriel(res.ajoutes ?? 0, "profil rangé", "profils rangés")} dans « ${res.nom} »` +
          (deja > 0 ? ` (${deja > 1 ? `${deja} y étaient déjà` : "1 y était déjà"}).` : ".")
      );
      setNom("");
      onDone?.();
    });
  }

  return (
    <div className="flex flex-col gap-4">
      {listes.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-semibold text-text">Dans une liste de l&apos;équipe</p>
          <div className="flex flex-wrap gap-2">
            {listes.map((l) => (
              <button key={l.id} type="button" disabled={enCours} onClick={() => ranger({ listeId: l.id })} className={cn(pastille, eteinte)}>
                ＋ {l.nom} ({l.nombre})
              </button>
            ))}
          </div>
        </div>
      )}
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          ranger({ nom });
        }}
      >
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm font-semibold text-text">
          {listes.length > 0 ? "Ou dans une nouvelle liste" : "Nom de la nouvelle liste"}
          <Input value={nom} maxLength={NOM_LISTE_MAX} onChange={(e) => setNom(e.target.value)} placeholder="Ex. Habitués, Bons en époque…" />
        </label>
        <Button type="submit" disabled={enCours || !nom.trim()}>
          {enCours ? "…" : "⭐ Créer et ranger"}
        </Button>
      </form>
      {info && (
        <p role="status" className="rounded-xl border-2 border-border-strong bg-ink-raised px-3 py-2 text-sm font-semibold text-text">
          {info}
        </p>
      )}
      {erreur && (
        <p role="alert" className="text-sm font-semibold text-text">
          ⚠️ {erreur}
        </p>
      )}
    </div>
  );
}

// Bloc de la fiche profil : les listes de l'équipe en pastilles — « ✓ » = le profil y est rangé, un clic le range ou
// le sort. Une nouvelle liste se crée en tapant son nom.
export function ListesDuProfil({ figurantId, listes, dedans }: { figurantId: string; listes: ListeProfils[]; dedans: string[] }) {
  const [ici, setIci] = useState<Set<string>>(new Set(dedans));
  const [creees, setCreees] = useState<ListeProfils[]>([]);
  const [nom, setNom] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  const toutes = [...listes, ...creees.filter((c) => !listes.some((l) => l.id === c.id))];

  function basculer(l: ListeProfils) {
    if (enCours) return;
    setErreur(null);
    const dedansAvant = ici.has(l.id);
    demarrer(async () => {
      const res = dedansAvant ? await retirerDeLaListe(l.id, [figurantId]) : await ajouterAUneListe({ listeId: l.id }, [figurantId]);
      if (res.error) {
        setErreur(res.error);
        return;
      }
      setIci((avant) => {
        const suite = new Set(avant);
        if (dedansAvant) suite.delete(l.id);
        else suite.add(l.id);
        return suite;
      });
    });
  }

  function creer() {
    if (enCours || !nom.trim()) return;
    setErreur(null);
    demarrer(async () => {
      const res = await ajouterAUneListe({ nom }, [figurantId]);
      if (res.error || !res.listeId) {
        setErreur(res.error ?? "La liste n'a pas pu être créée.");
        return;
      }
      const id = res.listeId;
      setCreees((avant) => (avant.some((c) => c.id === id) ? avant : [...avant, { id, nom: res.nom ?? nom.trim(), nombre: 1 }]));
      setIci((avant) => new Set(avant).add(id));
      setNom("");
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {toutes.length === 0 && <span className="text-sm text-text-muted">Aucune liste pour l&apos;instant : crée la première ci-dessous.</span>}
        {toutes.map((l) => {
          const dedansIci = ici.has(l.id);
          return (
            <button
              key={l.id}
              type="button"
              disabled={enCours}
              aria-pressed={dedansIci}
              title={dedansIci ? `Sortir de la liste ${l.nom}` : `Ranger dans la liste ${l.nom}`}
              onClick={() => basculer(l)}
              className={cn(pastille, dedansIci ? allumee : eteinte)}
            >
              {/* Rangé : la coche « ✓ » vient du site (boutons aria-pressed, globals.css). */}
              {dedansIci ? "" : "＋ "}
              {l.nom}
            </button>
          );
        })}
      </div>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          creer();
        }}
      >
        <label className="flex w-full flex-col gap-1 text-sm font-semibold text-text sm:w-72">
          Nouvelle liste
          <Input value={nom} maxLength={NOM_LISTE_MAX} onChange={(e) => setNom(e.target.value)} placeholder="Ex. Habitués, À rappeler…" />
        </label>
        <Button type="submit" variant="secondary" disabled={enCours || !nom.trim()}>
          {enCours ? "…" : "⭐ Créer et ranger"}
        </Button>
      </form>
      {erreur && (
        <p role="alert" className="text-sm font-semibold text-text">
          ⚠️ {erreur}
        </p>
      )}
    </div>
  );
}
