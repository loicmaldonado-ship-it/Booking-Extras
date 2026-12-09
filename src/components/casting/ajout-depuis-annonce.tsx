"use client";

import { SelectMenu } from "@/components/ui/menu-choix";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import Image from "@/components/ui/image";
import { Modale } from "@/components/ui/modale";
import { cn } from "@/lib/cn";
import { nomComplet } from "@/lib/noms";
import {
  ajouterCandidaturesAuRole,
  listerCandidatsPourRole,
  portraitsDeCandidatures,
  type AnnonceAvecCandidats,
  type CandidatAnnonce,
} from "@/lib/casting/actions";
import { Squelette } from "@/components/ui/squelette";

const PAR_PAGE = 30;

// « 34 ans · Les Lilas · 175 cm · 68 kg · Femme » : ce qui sert à reconnaître la personne d'un coup d'œil.
function resume(c: CandidatAnnonce): string {
  return [
    c.age != null ? `${c.age} ans` : null,
    c.genre,
    c.ville,
    c.tailleCm ? `${c.tailleCm} cm` : null,
    c.poidsKg ? `${c.poidsKg} kg` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

// Onglet du classeur de Candidatures : « a_trier » (rangé nulle part), « tous » (sauf OUT) ou un onglet précis.
function dansOnglet(c: { ongletId: string | null }, onglet: string, ongletOut: string | null): boolean {
  if (onglet === "a_trier") return c.ongletId === null;
  if (onglet === "tous") return c.ongletId === null || c.ongletId !== ongletOut;
  return c.ongletId === onglet;
}

// Ajoute à un rôle des personnes qui ont postulé à une annonce du projet : on choisit l'annonce, on coche, on ajoute.
export function AjoutDepuisAnnonce({ roleId, roleNom }: { roleId: string; roleNom: string }) {
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const [annonces, setAnnonces] = useState<AnnonceAvecCandidats[] | null>(null);
  const [annonceId, setAnnonceId] = useState("");
  const [coches, setCoches] = useState<Set<string>>(new Set());
  const [recherche, setRecherche] = useState("");
  // Onglet du classeur de Candidatures : « tous » (sauf OUT), « a_trier » ou l'id d'un onglet.
  const [onglet, setOnglet] = useState("tous");
  const [erreur, setErreur] = useState<string | null>(null);
  const [bilan, setBilan] = useState<string | null>(null);
  const [portraits, setPortraits] = useState<Record<string, string | null>>({});
  const [nbAffiches, setNbAffiches] = useState(PAR_PAGE);
  const [chargement, demarrerChargement] = useTransition();
  const [pending, demarrer] = useTransition();

  function ouvrir() {
    setOuvert(true);
    setErreur(null);
    setBilan(null);
    setCoches(new Set());
    demarrerChargement(async () => {
      const res = await listerCandidatsPourRole(roleId);
      if (res.error || !res.annonces) {
        setErreur(res.error ?? "Impossible de charger les annonces.");
        return;
      }
      setAnnonces(res.annonces);
      // Ouvre sur la première annonce qui a des candidat·es (les annonces vides sont en bas de la liste).
      setAnnonceId((actuelle) => actuelle || (res.annonces!.find((a) => a.candidats.length > 0) ?? res.annonces![0])?.id || "");
    });
  }

  function fermer() {
    setOuvert(false);
    setRecherche("");
  }

  const annonce = annonces?.find((a) => a.id === annonceId) ?? null;
  const ongletOut = annonce?.onglets.find((o) => o.out)?.id ?? null;
  const tabs = annonce
    ? [
        { key: "a_trier", label: "📥 À trier" },
        ...annonce.onglets.filter((o) => !o.out).map((o) => ({ key: o.id, label: o.label })),
        { key: "tous", label: "👥 Tous" },
        ...annonce.onglets.filter((o) => o.out).map((o) => ({ key: o.id, label: o.label })),
      ]
    : [];
  const simple = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const visibles = useMemo(() => {
    if (!annonce) return [];
    const q = simple(recherche.trim());
    return annonce.candidats.filter(
      (c) => dansOnglet(c, onglet, ongletOut) && (!q || simple(`${c.prenom} ${c.nom}`).includes(q) || simple(`${c.nom} ${c.prenom}`).includes(q))
    );
  }, [annonce, recherche, onglet, ongletOut]);
  const affiches = visibles.slice(0, nbAffiches);
  const cochables = visibles.filter((c) => !c.dejaDansRole);
  const toutCoche = cochables.length > 0 && cochables.every((c) => coches.has(c.candidatureId));

  // Photos : seulement pour les personnes affichées, par lots (une annonce peut en compter des centaines).
  const aCharger = affiches.filter((c) => !(c.candidatureId in portraits)).map((c) => c.candidatureId);
  const cleACharger = aCharger.join(",");
  useEffect(() => {
    if (!ouvert || !cleACharger) return;
    const ids = cleACharger.split(",");
    let actif = true;
    portraitsDeCandidatures(roleId, ids).then((res) => {
      if (!actif) return;
      const recus = res.portraits ?? {};
      setPortraits((p) => ({ ...p, ...Object.fromEntries(ids.map((id) => [id, recus[id] ?? null])) }));
    });
    return () => {
      actif = false;
    };
  }, [ouvert, cleACharger, roleId]);

  function basculer(id: string) {
    setCoches((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  function toutBasculer() {
    setCoches((s) => {
      const n = new Set(s);
      for (const c of cochables) {
        if (toutCoche) n.delete(c.candidatureId);
        else n.add(c.candidatureId);
      }
      return n;
    });
  }

  function ajouter() {
    setErreur(null);
    setBilan(null);
    demarrer(async () => {
      const res = await ajouterCandidaturesAuRole(roleId, Array.from(coches));
      if (res.error) {
        setErreur(res.error);
        return;
      }
      const morceaux = [
        `${res.ok ?? 0} ajouté${(res.ok ?? 0) > 1 ? "·es" : "·e"} à « ${roleNom} »`,
        res.deja ? `${res.deja} déjà dans le rôle` : null,
        res.echecs ? `${res.echecs} impossible${res.echecs > 1 ? "s" : ""} (email manquant ?)` : null,
      ].filter(Boolean);
      setBilan(morceaux.join(" · "));
      setCoches(new Set());
      router.refresh();
      // La liste est rechargée pour griser ceux qui viennent d'entrer dans le rôle.
      const maj = await listerCandidatsPourRole(roleId);
      if (maj.annonces) setAnnonces(maj.annonces);
    });
  }

  return (
    <>
      <Button type="button" variant="secondary" onClick={ouvrir}>
        📋 Ajouter depuis une annonce
      </Button>
      {ouvert && (
        <Modale
          titre="📋 Ajouter depuis une annonce"
          sousTitre={`Les personnes cochées rejoignent « ${roleNom} ».`}
          onClose={fermer}
          bloquee={pending}
          large
        >
          {chargement && !annonces ? (
            <Squelette n={4} />
          ) : annonces && annonces.length === 0 ? (
            <p className="text-sm text-text-muted">Ce projet n&apos;a pas encore d&apos;annonce.</p>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-end gap-3">
                <label className="flex flex-col gap-1 text-xs text-text-muted">
                  Annonce
                  <SelectMenu
                    value={annonceId}
                    onChange={(e) => {
                      setAnnonceId(e.target.value);
                      setOnglet("tous");
                      setNbAffiches(PAR_PAGE);
                      setCoches(new Set());
                      setBilan(null);
                    }}
                    disabled={pending}
                    className="min-w-56 rounded-lg border border-border bg-ink px-3 py-2 text-sm text-text outline-none focus:border-coral"
                  >
                    {(annonces ?? []).map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.titre} ({a.candidats.length})
                      </option>
                    ))}
                  </SelectMenu>
                </label>
                <input
                  value={recherche}
                  onChange={(e) => {
                    setRecherche(e.target.value);
                    setNbAffiches(PAR_PAGE);
                  }}
                  placeholder="Chercher un nom…"
                  aria-label="Chercher un nom"
                  className="w-56 rounded-full border border-border bg-ink px-4 py-2 text-sm outline-none focus:border-coral"
                />
                {cochables.length > 0 && (
                  <button
                    type="button"
                    onClick={toutBasculer}
                    disabled={pending}
                    className="rounded-full border-2 border-border-strong px-3 py-1 text-xs font-semibold hover:border-coral"
                  >
                    {toutCoche ? "Tout décocher" : `Tout cocher (${cochables.length})`}
                  </button>
                )}
              </div>

              {annonce && annonce.candidats.length > 0 && (
                <nav aria-label="Onglets de Candidatures" className="flex flex-wrap items-end gap-1 border-b-2 border-border">
                  {tabs.map((t) => {
                    const actif = onglet === t.key;
                    return (
                      <button
                        key={t.key}
                        type="button"
                        aria-pressed={actif}
                        disabled={pending}
                        onClick={() => {
                          setOnglet(t.key);
                          setNbAffiches(PAR_PAGE);
                        }}
                        className={cn(
                          "-mb-0.5 flex items-center gap-1.5 rounded-t-xl border-2 px-3 py-1.5 text-sm font-medium transition-colors",
                          actif ? "border-border border-b-ink bg-ink text-text" : "border-transparent text-text-muted hover:bg-ink-raised hover:text-text"
                        )}
                      >
                        {t.label}
                        <span className={cn("rounded-full px-1.5 py-0.5 text-[11px] tabular-nums", actif ? "bg-coral/15 text-coral" : "bg-ink-raised-2")}>
                          {annonce.candidats.filter((c) => dansOnglet(c, t.key, ongletOut)).length}
                        </span>
                      </button>
                    );
                  })}
                </nav>
              )}

              {annonce && annonce.candidats.length === 0 && <p className="text-sm text-text-muted">Personne n&apos;a encore postulé à cette annonce.</p>}
              {annonce && annonce.candidats.length > 0 && visibles.length === 0 && (
                <p className="text-sm text-text-muted">{recherche.trim() ? "Aucun nom ne correspond." : "Personne dans cet onglet."}</p>
              )}

              <ul className="flex max-h-[55vh] flex-col overflow-y-auto rounded-lg border border-border">
                {affiches.map((c) => (
                  <li key={c.candidatureId} className="border-b border-border last:border-b-0">
                    <label className={cn("flex cursor-pointer items-start gap-3 px-3 py-2.5 text-sm", c.dejaDansRole && "cursor-default opacity-60")}>
                      <input
                        type="checkbox"
                        checked={c.dejaDansRole || coches.has(c.candidatureId)}
                        disabled={c.dejaDansRole || pending}
                        onChange={() => basculer(c.candidatureId)}
                        className="mt-1 shrink-0 accent-coral"
                      />
                      <span className="relative h-[72px] w-14 shrink-0 overflow-hidden rounded-md border border-border bg-ink-raised">
                        {portraits[c.candidatureId] ? (
                          <Image src={portraits[c.candidatureId]!} alt="" fill sizes="56px" className="object-cover" />
                        ) : (
                          <span className="flex h-full items-center justify-center text-[10px] text-text-muted">
                            {c.candidatureId in portraits ? "Pas de photo" : "…"}
                          </span>
                        )}
                      </span>
                      <span className="flex min-w-0 flex-col gap-0.5">
                        <span className="font-semibold">
                          {nomComplet(c)}
                          {c.estComedien && <span className="ml-2 text-xs font-normal text-text-muted">comédien·ne</span>}
                          {c.dejaDansRole && <span className="ml-2 text-xs font-normal text-text-muted">déjà dans ce rôle</span>}
                        </span>
                        <span className="text-xs text-text-muted">{resume(c) || "Infos non renseignées"}</span>
                        {c.partenaire && <span className="text-xs font-medium">👫 avec {c.partenaire}</span>}
                        {c.message && <span className="line-clamp-2 text-xs">{c.message}</span>}
                      </span>
                    </label>
                  </li>
                ))}
                {visibles.length > affiches.length && (
                  <li className="p-2">
                    <button
                      type="button"
                      onClick={() => setNbAffiches((n) => n + PAR_PAGE)}
                      className="rounded-full border-2 border-border-strong px-3 py-1 text-xs font-semibold hover:border-coral"
                    >
                      Afficher plus ({visibles.length - affiches.length} restant{visibles.length - affiches.length > 1 ? "s" : ""})
                    </button>
                  </li>
                )}
              </ul>

              {erreur && <p role="alert" className="text-sm text-danger">{erreur}</p>}
              {bilan && <p className="text-sm font-medium">{bilan}</p>}

              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" disabled={pending || coches.size === 0} onClick={ajouter}>
                  {pending ? "Ajout…" : `Ajouter (${coches.size})`}
                </Button>
                <Button type="button" variant="ghost" disabled={pending} onClick={fermer}>
                  Fermer
                </Button>
              </div>
            </div>
          )}
          {erreur && !annonces && <p role="alert" className="text-sm text-danger">{erreur}</p>}
        </Modale>
      )}
    </>
  );
}
