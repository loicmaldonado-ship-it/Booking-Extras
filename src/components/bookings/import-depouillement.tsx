"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Modale } from "@/components/ui/modale";
import { MenuChoix, type OptionMenu } from "@/components/ui/menu-choix";
import { formatDateLong, formatDayMonth } from "@/lib/format-date";
import { formatTournageLabel } from "@/lib/casting/types";
import {
  episodesDuProjet,
  lireDepouillement,
  periode,
  preparerImport,
  type Depouillement,
  type JourneePlan,
  type MorceauPdf,
  type PlanImport,
} from "@/lib/bookings/depouillement";
import { appliquerDepouillement, etatPourDepouillement, type ResultatDepouillement } from "@/lib/bookings/depouillement-actions";

// Import d'un dépouillement (17/12/2026 — demande de Loïc). On dépose le PDF : le site le lit ici, dans le navigateur
// (le document ne part nulle part), et montre ce qu'il s'apprête à écrire. Rien n'est écrit avant « Appliquer ».
//   1. les journées de figuration, avec leurs besoins par fonction ;
//   2. les dates de tournage des fiches du Casting (rôles, silhouettes, doublures) ;
//   3. les fiches « Doublure » qui manquent au Casting (19/12/2026 — Loïc : « ajoute les doublures dans casting et
//      besoin journée tournage booking ») ; chaque doublure est aussi un besoin de sa journée.
// chaque ligne se coche ou se décoche, et une fiche se rattache à la main à la bonne ligne du document.

const TAILLE_MAX = 30 * 1024 * 1024;

async function lirePdf(fichier: File): Promise<MorceauPdf[][]> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  const tache = pdfjs.getDocument({ data: new Uint8Array(await fichier.arrayBuffer()) });
  const doc = await tache.promise;
  const pages: MorceauPdf[][] = [];
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const contenu = await page.getTextContent();
      const morceaux: MorceauPdf[] = [];
      for (const item of contenu.items) {
        if (!("str" in item) || !item.str.trim()) continue;
        morceaux.push({ x: item.transform[4], y: item.transform[5], t: item.str, h: item.height, w: item.width });
      }
      pages.push(morceaux);
    }
  } finally {
    await tache.destroy();
  }
  return pages;
}

const pluriel = (n: number, mot: string, motPluriel = `${mot}s`) => `${n} ${n > 1 ? motPluriel : mot}`;

function EnTeteSection({ titre, detail, children }: { titre: string; detail?: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-2 border-b-2 border-text pb-1.5">
      <div>
        <h4 className="text-base font-semibold">{titre}</h4>
        {detail && <p className="text-sm text-text-muted">{detail}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

// Doublures et stand-in : des besoins de la journée, mais pas de la figuration annoncée par le document.
const estDoublure = (fonction: string) => /^(?:doublure|stand-in)\b/i.test(fonction);

function LigneJournee({ j, cochee, onToggle }: { j: JourneePlan; cochee: boolean; onToggle: () => void }) {
  const id = `dep-jour-${j.date}`;
  const doublures = j.besoins.filter((b) => estDoublure(b.fonction)).reduce((s, b) => s + b.quantite, 0);
  const figuration = j.total - doublures;
  return (
    <li className="flex gap-3 rounded-xl border border-border-strong bg-ink px-3 py-2.5">
      <input id={id} type="checkbox" checked={cochee} onChange={onToggle} className="mt-1 h-5 w-5 shrink-0 accent-coral" />
      <div className="flex min-w-0 flex-col gap-1">
        <label htmlFor={id} className="cursor-pointer font-semibold">
          {formatDateLong(j.date)} · {[figuration > 0 || doublures === 0 ? pluriel(figuration, "figurant·e", "figurant·es") : null, doublures > 0 ? pluriel(doublures, "doublure") : null].filter(Boolean).join(" + ")}
          <span className="ml-2 rounded-full border border-border-strong px-2 py-0.5 text-xs font-semibold">
            {j.etat === "nouvelle" ? "Nouvelle journée" : "Journée déjà créée : changements"}
          </span>
        </label>
        <p className="text-sm">
          {j.besoins.map((b, i) => (
            <span key={b.fonction}>
              {i > 0 && " · "}
              <span className={j.etat === "changee" && b.avant !== b.quantite ? "font-semibold underline" : undefined}>
                {b.quantite} × {b.fonction}
                {j.etat === "changee" && b.avant !== b.quantite && (b.avant === null ? " (nouveau)" : ` (au lieu de ${b.avant})`)}
              </span>
            </span>
          ))}
        </p>
        {j.totalAnnonce !== null && j.totalAnnonce > 0 && j.totalAnnonce !== figuration && (
          <p className="text-xs text-text-muted">
            Le document annonce {j.totalAnnonce} pour ce jour : une même fonction y est écrite de deux façons, elle n&apos;est comptée qu&apos;une fois ici.
          </p>
        )}
        {j.profils > 0 && (
          <p className="text-xs font-semibold">
            👥 {pluriel(j.profils, "profil")} déjà dans cette journée : {j.profils > 1 ? "ils y restent" : "il y reste"}, seuls les besoins changent.
            {j.deplaceeVers &&
              ` Ses besoins actuels sont ceux que le document prévoit maintenant le ${formatDayMonth(j.deplaceeVers)} : la journée a sans doute changé de date. Pour emmener les profils avec elle, passe par « 🔀 Nouvelle journée PDT » dans la journée.`}
          </p>
        )}
        {j.disparus.length > 0 && (
          <p className="text-xs font-semibold">
            ⚠️ Plus dans le document, laissé en place : {j.disparus.map((d) => `${d.quantite} × ${d.fonction}`).join(" · ")}
          </p>
        )}
      </div>
    </li>
  );
}

type Etape = "choix" | "lecture" | "verification" | "fait";

export function ImportDepouillement({ projetId }: { projetId: string }) {
  const champ = useRef<HTMLInputElement>(null);
  const [ouverte, setOuverte] = useState(false);
  const [etape, setEtape] = useState<Etape>("choix");
  const [erreur, setErreur] = useState<string | null>(null);
  const [nomFichier, setNomFichier] = useState("");
  const [dep, setDep] = useState<Depouillement | null>(null);
  const [plan, setPlan] = useState<PlanImport | null>(null);
  const [jours, setJours] = useState<Set<string>>(new Set());
  // fiche du Casting → ligne du document choisie ("" = aucune)
  const [lignes, setLignes] = useState<Record<string, string>>({});
  const [fiches, setFiches] = useState<Set<string>>(new Set());
  // Doublures sans fiche au Casting, à créer (clé de la ligne du document).
  const [aCreer, setACreer] = useState<Set<string>>(new Set());
  const [resultat, setResultat] = useState<ResultatDepouillement | null>(null);
  const [pending, startTransition] = useTransition();

  function fermer() {
    setOuverte(false);
    setEtape("choix");
    setErreur(null);
    setDep(null);
    setPlan(null);
    setResultat(null);
  }

  async function charger(fichier: File) {
    setErreur(null);
    if (fichier.type !== "application/pdf" && !/\.pdf$/i.test(fichier.name)) return setErreur("Choisis un fichier PDF.");
    if (fichier.size > TAILLE_MAX) return setErreur("Ce PDF est trop lourd (30 Mo au maximum).");
    setNomFichier(fichier.name);
    setEtape("lecture");
    try {
      const [pages, lu] = await Promise.all([lirePdf(fichier), etatPourDepouillement(projetId)]);
      if (lu.error || !lu.etat) throw new Error(lu.error ?? "Impossible de lire le projet.");
      const d = lireDepouillement(pages, { episodes: episodesDuProjet(lu.etat.roles.map((r) => r.nom)) });
      if (d.jours.length === 0) {
        setEtape("choix");
        return setErreur(
          pages.every((p) => p.length === 0)
            ? "Ce PDF ne contient pas de texte (c'est sans doute une image scannée) : je ne peux pas le lire."
            : "Je n'ai trouvé aucun jour de tournage dans ce document. Il faut des lignes qui commencent par une date (« lun. 15/02/2027 »)."
        );
      }
      const p = preparerImport(d, lu.etat);
      const parCle = new Map(p.candidats.map((c) => [c.cle, c]));
      setDep(d);
      setPlan(p);
      // Cochées d'office : les journées nouvelles ou modifiées, et les fiches dont la correspondance est sûre et dont
      // la date change.
      setJours(new Set(p.journees.filter((j) => j.etat !== "identique").map((j) => j.date)));
      setLignes(Object.fromEntries(p.roles.map((r) => [r.id, r.propose ?? ""])));
      setACreer(new Set(p.nouvellesDoublures.map((d) => d.cle)));
      setFiches(
        new Set(
          p.roles
            .filter((r) => {
              if (!r.sur || !r.propose) return false;
              const apres = periode(parCle.get(r.propose)!.jours);
              return apres.debut !== r.avant.debut || apres.fin !== r.avant.fin;
            })
            .map((r) => r.id)
        )
      );
      setEtape("verification");
    } catch (e) {
      setEtape("choix");
      setErreur(e instanceof Error && e.message ? `Lecture impossible : ${e.message}` : "Lecture impossible : le PDF est peut-être protégé ou abîmé.");
    }
  }

  const parCle = useMemo(() => new Map((plan?.candidats ?? []).map((c) => [c.cle, c])), [plan]);
  const options = useMemo<OptionMenu[]>(
    () => [
      { value: "", label: "— Aucune ligne —" },
      ...(plan?.candidats ?? []).map((c) => ({
        value: c.cle,
        label: `${c.libelle} — ${c.jours.map(formatDayMonth).join(", ")}`,
        groupe: c.type === "role" ? "Rôles du document" : c.type === "doublure" ? "Doublures du document" : "Silhouettes du document",
      })),
    ],
    [plan]
  );

  const aFaire = plan?.journees.filter((j) => j.etat !== "identique") ?? [];
  const identiques = (plan?.journees.length ?? 0) - aFaire.length;
  const fichesChoisies = (plan?.roles ?? []).flatMap((r) => {
    const c = fiches.has(r.id) ? parCle.get(lignes[r.id] ?? "") : undefined;
    const p = c ? periode(c.jours) : null;
    return p?.debut ? [{ id: r.id, debut: p.debut, fin: p.fin }] : [];
  });
  const journeesChoisies = aFaire.filter((j) => jours.has(j.date));
  const fichesACreer = (plan?.nouvellesDoublures ?? []).flatMap((d) => {
    const p = periode(d.jours);
    return aCreer.has(d.cle) && p.debut ? [{ nom: d.nom, debut: p.debut, fin: p.fin, episode: d.episode }] : [];
  });
  const rien = journeesChoisies.length === 0 && fichesChoisies.length === 0 && fichesACreer.length === 0;
  const nouvelles = journeesChoisies.filter((j) => j.etat === "nouvelle").length;

  function appliquer() {
    setErreur(null);
    startTransition(async () => {
      const res = await appliquerDepouillement(projetId, {
        journees: journeesChoisies.map((j) => ({ date: j.date, besoins: j.besoins.map((b) => ({ fonction: b.fonction, quantite: b.quantite })) })),
        roles: fichesChoisies,
        nouvellesFiches: fichesACreer,
      });
      if (res.error) return setErreur(res.error);
      setResultat(res);
      // L'action fait relire la page (journées, compteurs) : pas de router.refresh() en plus.
      setEtape("fait");
    });
  }

  const groupes = plan
    ? [
        { cle: "sures", titre: "Correspondance sûre", roles: plan.roles.filter((r) => r.sur) },
        { cle: "verifier", titre: "À vérifier : la ligne proposée n'est qu'une piste", roles: plan.roles.filter((r) => !r.sur && r.propose) },
        { cle: "aucune", titre: "Pas trouvées dans le document", roles: plan.roles.filter((r) => !r.propose) },
      ].filter((g) => g.roles.length > 0)
    : [];

  return (
    <>
      <Button type="button" variant="secondary" onClick={() => setOuverte(true)} className="self-start" title="Créer les journées de figuration et dater les rôles d'après un dépouillement en PDF">
        📄 Importer un dépouillement (PDF)
      </Button>
      {ouverte && (
        <Modale
          titre="📄 Importer un dépouillement"
          sousTitre={
            etape === "verification"
              ? `${nomFichier} — vérifie, décoche ce que tu ne veux pas, puis « Appliquer ».`
              : "Les journées de figuration et les dates de tournage des rôles, d'après le PDF du dépouillement."
          }
          onClose={fermer}
          bloquee={pending || etape === "lecture"}
          tresLarge={etape === "verification"}
          large
        >
          {erreur && (
            <p role="alert" className="rounded-xl border-2 border-text bg-ink px-3 py-2 text-sm font-semibold">
              ⚠️ {erreur}
            </p>
          )}

          {etape === "choix" && (
            <div className="flex flex-col gap-3">
              <p className="text-sm">
                Choisis le PDF du dépouillement (rôles, silhouettes, figuration, jour par jour). Il est lu ici, sur ton ordinateur : le document
                lui-même n&apos;est pas envoyé sur le site. Tu vois ensuite tout ce qui serait écrit, et rien ne l&apos;est avant que tu valides.
              </p>
              <input
                ref={champ}
                type="file"
                accept="application/pdf,.pdf"
                className="sr-only"
                aria-label="PDF du dépouillement"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) void charger(f);
                }}
              />
              <Button type="button" className="self-start" onClick={() => champ.current?.click()}>
                Choisir le PDF
              </Button>
            </div>
          )}

          {etape === "lecture" && <p className="text-sm font-semibold">Lecture de « {nomFichier} »…</p>}

          {etape === "verification" && plan && dep && (
            <div className="flex flex-col gap-6">
              <p className="text-sm">
                Lu : du {formatDayMonth(dep.jours[0].date)} au {formatDayMonth(dep.jours[dep.jours.length - 1].date)},{" "}
                {pluriel(plan.journees.length, "journée")} avec de la figuration ; {pluriel(dep.lignes.filter((l) => l.type === "role").length, "rôle")} et{" "}
                {pluriel(dep.lignes.filter((l) => l.type === "silhouette").length, "silhouette")}
                {dep.lignes.some((l) => l.type === "doublure") ? ` et ${pluriel(dep.lignes.filter((l) => l.type === "doublure").length, "doublure")}` : ""}.
              </p>
              {dep.avertissements.length > 0 && (
                <ul className="flex flex-col gap-1 rounded-xl border-2 border-text bg-ink px-3 py-2 text-sm">
                  {dep.avertissements.map((a) => (
                    <li key={a}>⚠️ {a}</li>
                  ))}
                </ul>
              )}

              <section className="flex flex-col gap-3" aria-label="Journées de figuration">
                <EnTeteSection
                  titre={`1. Journées de figuration (Bookings) — ${aFaire.length} à écrire`}
                  detail="Pour chaque fonction : le plus grand nombre demandé dans une séquence du jour."
                >
                  {aFaire.length > 1 && (
                    <>
                      <Button type="button" variant="ghost" taille="petit" onClick={() => setJours(new Set(aFaire.map((j) => j.date)))}>
                        Tout cocher
                      </Button>
                      <Button type="button" variant="ghost" taille="petit" onClick={() => setJours(new Set())}>
                        Tout décocher
                      </Button>
                    </>
                  )}
                </EnTeteSection>
                {identiques > 0 && (
                  <p className="text-sm">
                    {identiques === plan.journees.length ? "Toutes les journées" : pluriel(identiques, "journée")} du document{" "}
                    {identiques > 1 ? "sont déjà sur le site, à l'identique" : "est déjà sur le site, à l'identique"} : rien à faire pour{" "}
                    {identiques > 1 ? "elles" : "elle"}.
                  </p>
                )}
                {plan.journees.length === 0 && <p className="text-sm">Ce document ne prévoit de figuration aucun jour.</p>}
                <ul className="flex flex-col gap-2">
                  {aFaire.map((j) => (
                    <LigneJournee
                      key={j.date}
                      j={j}
                      cochee={jours.has(j.date)}
                      onToggle={() =>
                        setJours((prev) => {
                          const next = new Set(prev);
                          if (!next.delete(j.date)) next.add(j.date);
                          return next;
                        })
                      }
                    />
                  ))}
                </ul>
                {plan.journeesAbsentes.length > 0 && (
                  <p className="rounded-xl border-2 border-text bg-ink px-3 py-2 text-sm">
                    ⚠️ Le document ne prévoit plus de figuration le {plan.journeesAbsentes.map(formatDayMonth).join(", ")}, alors que le site y a des besoins.
                    Rien n&apos;est touché : si la journée a bougé, passe par « Nouvelle journée PDT » dans la journée.
                  </p>
                )}
              </section>

              <section className="flex flex-col gap-3" aria-label="Dates de tournage dans le Casting">
                <EnTeteSection
                  titre={`2. Dates de tournage dans le Casting — ${fichesChoisies.length} à écrire`}
                  detail="Chaque fiche du Casting face à sa ligne dans le document. Un rôle qui tourne en pointillé reçoit son premier et son dernier jour."
                />
                {plan.roles.length === 0 && <p className="text-sm">Ce projet n&apos;a pas encore de fiche dans le Casting.</p>}
                {groupes.map((g) => (
                  <div key={g.cle} className="flex flex-col gap-2">
                    <h5 className="text-sm font-semibold">
                      {g.titre} ({g.roles.length})
                    </h5>
                    <ul className="flex flex-col gap-2">
                      {g.roles.map((r) => {
                        const c = parCle.get(lignes[r.id] ?? "");
                        const apres = c ? periode(c.jours) : null;
                        const aJour = !!apres && apres.debut === r.avant.debut && apres.fin === r.avant.fin;
                        const id = `dep-fiche-${r.id}`;
                        return (
                          <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-border-strong bg-ink px-3 py-2">
                            <input
                              id={id}
                              type="checkbox"
                              checked={fiches.has(r.id) && !!c && !aJour}
                              disabled={!c || aJour}
                              onChange={() =>
                                setFiches((prev) => {
                                  const next = new Set(prev);
                                  if (!next.delete(r.id)) next.add(r.id);
                                  return next;
                                })
                              }
                              className="h-5 w-5 shrink-0 accent-coral"
                            />
                            <label htmlFor={id} className="min-w-0 flex-1 basis-56 cursor-pointer font-semibold">
                              {r.nom}
                              <span className="ml-2 text-xs font-normal text-text-muted">{r.categorie === "silhouette" ? "Silhouette" : r.categorie === "doublure" ? "Doublure" : "Rôle"}</span>
                            </label>
                            <MenuChoix
                              value={lignes[r.id] ?? ""}
                              options={options}
                              majuscules={false}
                              label={`Ligne du document pour ${r.nom}`}
                              className="max-w-full basis-72"
                              onChange={(v) => {
                                setLignes((prev) => ({ ...prev, [r.id]: v }));
                                // Choisir une ligne à la main, c'est la valider.
                                setFiches((prev) => {
                                  const next = new Set(prev);
                                  if (v) next.add(r.id);
                                  else next.delete(r.id);
                                  return next;
                                });
                              }}
                            />
                            <span className="basis-full text-sm sm:basis-auto">
                              {!apres?.debut
                                ? r.avant.debut
                                  ? `Reste : ${formatTournageLabel(r.avant.debut, r.avant.fin)}`
                                  : "Pas de date"
                                : aJour
                                  ? `Déjà à jour : ${formatTournageLabel(apres.debut, apres.fin)}`
                                  : `${formatTournageLabel(apres.debut, apres.fin)}${r.avant.debut ? ` (aujourd'hui : ${formatTournageLabel(r.avant.debut, r.avant.fin)})` : ""}`}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </section>

              {plan.nouvellesDoublures.length > 0 && (
                <section className="flex flex-col gap-3" aria-label="Nouvelles fiches Doublure dans le Casting">
                  <EnTeteSection
                    titre={`3. Doublures à ajouter au Casting — ${fichesACreer.length} à créer`}
                    detail="Doublures du document qui n'ont pas encore de fiche. Elles sont créées dans la catégorie Doublure, avec leurs dates de tournage ; chaque doublure est aussi un besoin de sa journée (partie 1)."
                  >
                    {plan.nouvellesDoublures.length > 1 && (
                      <>
                        <Button type="button" variant="ghost" taille="petit" onClick={() => setACreer(new Set(plan.nouvellesDoublures.map((d) => d.cle)))}>
                          Tout cocher
                        </Button>
                        <Button type="button" variant="ghost" taille="petit" onClick={() => setACreer(new Set())}>
                          Tout décocher
                        </Button>
                      </>
                    )}
                  </EnTeteSection>
                  <ul className="flex flex-col gap-2">
                    {plan.nouvellesDoublures.map((d) => {
                      const id = `dep-doublure-${d.cle}`;
                      const p = periode(d.jours);
                      return (
                        <li key={d.cle} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-border-strong bg-ink px-3 py-2">
                          <input
                            id={id}
                            type="checkbox"
                            checked={aCreer.has(d.cle)}
                            onChange={() =>
                              setACreer((prev) => {
                                const next = new Set(prev);
                                if (!next.delete(d.cle)) next.add(d.cle);
                                return next;
                              })
                            }
                            className="h-5 w-5 shrink-0 accent-coral"
                          />
                          <label htmlFor={id} className="min-w-0 flex-1 basis-56 cursor-pointer font-semibold">
                            {d.nom}
                            <span className="ml-2 text-xs font-normal text-text-muted">Doublure{d.episode ? ` · ${d.episode}` : ""}</span>
                          </label>
                          <span className="text-sm">
                            {p.debut ? formatTournageLabel(p.debut, p.fin) : "Pas de date"}
                            {d.jours.length > 2 && ` (${d.jours.length} jours : ${d.jours.map(formatDayMonth).join(", ")})`}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}

              <div className="sticky -bottom-5 -mx-5 -mb-5 flex flex-wrap items-center justify-between gap-3 border-t-2 border-text bg-ink-raised px-5 py-3">
                <p className="text-sm font-semibold">
                  {rien
                    ? "Rien n'est coché."
                    : `Tu vas ${[
                        nouvelles > 0 ? `créer ${pluriel(nouvelles, "journée")}` : null,
                        journeesChoisies.length - nouvelles > 0 ? `mettre à jour ${pluriel(journeesChoisies.length - nouvelles, "journée")}` : null,
                        fichesChoisies.length > 0 ? `dater ${pluriel(fichesChoisies.length, "fiche")} du Casting` : null,
                        fichesACreer.length > 0 ? `ajouter ${pluriel(fichesACreer.length, "doublure")} au Casting` : null,
                      ]
                        .filter(Boolean)
                        .join(", ")}.`}
                </p>
                <div className="flex items-center gap-2">
                  <Button type="button" variant="ghost" disabled={pending} onClick={fermer}>
                    Annuler
                  </Button>
                  <Button type="button" disabled={pending || rien} onClick={appliquer}>
                    {pending ? "Écriture…" : "Appliquer"}
                  </Button>
                </div>
              </div>
            </div>
          )}

          {etape === "fait" && resultat && (
            <div className="flex flex-col gap-3">
              <p className="text-sm font-semibold">
                C&apos;est fait :{" "}
                {[
                  (resultat.journeesCreees ?? 0) > 0 ? pluriel(resultat.journeesCreees ?? 0, "journée créée", "journées créées") : null,
                  (resultat.journeesMisesAJour ?? 0) > 0 ? pluriel(resultat.journeesMisesAJour ?? 0, "journée mise à jour", "journées mises à jour") : null,
                  (resultat.fichesDatees ?? 0) > 0 ? `${pluriel(resultat.fichesDatees ?? 0, "fiche datée", "fiches datées")} dans le Casting` : null,
                  (resultat.fichesCreees ?? 0) > 0 ? `${pluriel(resultat.fichesCreees ?? 0, "doublure ajoutée", "doublures ajoutées")} au Casting` : null,
                ]
                  .filter(Boolean)
                  .join(", ")}
                .
              </p>
              <Button type="button" className="self-start" onClick={fermer}>
                Fermer
              </Button>
            </div>
          )}
        </Modale>
      )}
    </>
  );
}
