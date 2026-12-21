"use client";

import { useMemo, useState } from "react";
import Link from "@/components/ui/lien";
import { Input } from "@/components/ui/field";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { formatDateShort } from "@/lib/format-date";
import { grouperParProjet } from "@/lib/projets/grouper";
import type { ImageProjet } from "@/lib/projets/rangement";
import { ETATS, compterEtats, filtrerAnnonces, type AnnonceCarte, type EtatAnnonce } from "@/lib/annonces/liste";
import { classeTitreProjet } from "@/components/projets/polices-titre";
import { VignetteProjet } from "@/components/projets/visuel-projet";

const PASTILLE = "whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold";

// Liste des annonces : une carte par annonce, rangées par projet (avec l'image du projet), recherche et filtres en
// boutons appliqués tout de suite.
export function GrilleAnnonces({
  annonces,
  visuels,
  accesCandidatures,
  depart,
}: {
  annonces: AnnonceCarte[];
  // Image et couleur de chaque projet, par identifiant.
  visuels: Record<string, { image: ImageProjet | null; couleur: string | null }>;
  // Sans accès aux candidatures, les compteurs ne sont pas montrés.
  accesCandidatures: boolean;
  // Filtres demandés dans l'adresse (liens venus d'ailleurs).
  depart: { recherche: string; etat: EtatAnnonce; projetId: string | null };
}) {
  const [recherche, setRecherche] = useState(depart.recherche);
  const [etat, setEtat] = useState<EtatAnnonce>(depart.etat);
  const [projetId, setProjetId] = useState<string | null>(depart.projetId);

  const projets = useMemo(() => {
    const parId = new Map<string, { id: string; nom: string; n: number }>();
    for (const a of annonces) {
      const p = parId.get(a.projetId) ?? { id: a.projetId, nom: a.projetNom?.trim() || "Sans projet", n: 0 };
      p.n++;
      parId.set(a.projetId, p);
    }
    return [...parId.values()].sort((a, b) => a.nom.localeCompare(b.nom, "fr", { sensitivity: "base" }));
  }, [annonces]);
  // Les nombres des boutons d'état suivent le projet choisi.
  const duProjet = useMemo(() => (projetId ? annonces.filter((a) => a.projetId === projetId) : annonces), [annonces, projetId]);
  const nombres = useMemo(() => compterEtats(duProjet), [duProjet]);
  const groupes = useMemo(
    () => grouperParProjet(filtrerAnnonces(annonces, { recherche, etat, projetId }), (a) => ({ id: a.projetId, nom: a.projetNom })),
    [annonces, recherche, etat, projetId]
  );
  const nbVisibles = groupes.reduce((n, g) => n + g.elements.length, 0);
  const filtre = recherche.trim() !== "" || etat !== "toutes" || projetId !== null;

  const bouton = (actif: boolean) =>
    cn(
      "rounded-full border-2 px-4 py-2 text-sm font-semibold transition-colors",
      actif ? "border-text bg-coral text-ink" : "border-border-strong bg-ink text-text hover:border-text"
    );
  const toutReafficher = () => {
    setRecherche("");
    setEtat("toutes");
    setProjetId(null);
  };

  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-ink-raised p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <Input
            aria-label="Chercher une annonce"
            placeholder="🔍 Chercher : titre, lieu, projet…"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            className="lg:max-w-sm"
          />
          <div className="flex flex-wrap gap-2" role="group" aria-label="État des annonces">
            {ETATS.filter((e) => e.cle === "toutes" || nombres[e.cle] > 0 || etat === e.cle)
              .filter((e) => accesCandidatures || e.cle !== "a_trier")
              .map((e) => (
                <button key={e.cle} type="button" className={bouton(etat === e.cle)} aria-pressed={etat === e.cle} onClick={() => setEtat(e.cle)}>
                  {e.label} · {nombres[e.cle]}
                </button>
              ))}
          </div>
          {filtre && (
            <button type="button" className={cn(bouton(false), "lg:ml-auto")} onClick={toutReafficher}>
              Tout réafficher
            </button>
          )}
        </div>
        {projets.length > 1 && (
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Projet">
            <span className="text-xs font-semibold uppercase tracking-wide text-text-muted">Projet</span>
            <button type="button" className={bouton(projetId === null)} aria-pressed={projetId === null} onClick={() => setProjetId(null)}>
              Tous · {annonces.length}
            </button>
            {projets.map((p) => (
              <button
                key={p.id}
                type="button"
                className={bouton(projetId === p.id)}
                aria-pressed={projetId === p.id}
                onClick={() => setProjetId(projetId === p.id ? null : p.id)}
              >
                {p.nom} · {p.n}
              </button>
            ))}
          </div>
        )}
      </div>

      {nbVisibles === 0 && (
        <div className="flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-border bg-ink-raised px-6 py-10 text-center text-sm text-text-muted">
          {annonces.length === 0 ? "Aucune annonce pour l’instant." : "Aucune annonce ne correspond."}
          {filtre && (
            <button type="button" className={bouton(false)} onClick={toutReafficher}>
              Tout réafficher
            </button>
          )}
        </div>
      )}

      {groupes.map((g) => {
        const visuel = g.projetId ? visuels[g.projetId] : undefined;
        return (
          <section key={g.projetId ?? "sans-projet"} className="flex flex-col gap-4" aria-label={`Annonces du projet ${g.nom}`}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-border-strong pb-2">
              <div className="flex min-w-0 flex-wrap items-center gap-3">
                <VignetteProjet nom={g.nom} image={visuel?.image ?? null} couleur={visuel?.couleur ?? null} className="h-12 w-12" />
                <h2 className={cn("min-w-0 break-words text-text", classeTitreProjet("moyen"))}>{g.nom}</h2>
                <span className="rounded-full bg-text px-2.5 py-0.5 text-xs font-bold text-ink">{g.elements.length}</span>
                <span className="text-sm text-text-muted">annonce{g.elements.length > 1 ? "s" : ""}</span>
              </div>
              {g.projetId && (
                <ButtonLink variant="ghost" taille="petit" href={`/projets/${g.projetId}`}>
                  Fiche projet →
                </ButtonLink>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Liste des annonces">
              {g.elements.map((a, i) => (
                <Link
                  key={a.id}
                  href={a.href}
                  className={cn(
                    "carte-survol carte-cascade flex flex-col gap-3 rounded-2xl border-2 border-border-strong p-4 shadow-sm",
                    a.ouverte ? "bg-ink" : "bg-ink-raised"
                  )}
                  style={{ "--rang": Math.min(i, 8) } as React.CSSProperties}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h3 className="min-w-0 flex-1 break-words text-lg font-bold leading-tight text-text">{a.titre}</h3>
                    <span className="flex flex-wrap justify-end gap-1.5">
                      <span className={cn(PASTILLE, a.ouverte ? "bg-turquoise text-white" : "bg-ink-raised-2 text-text")}>
                        {a.ouverte ? "Ouverte" : "Fermée"}
                      </span>
                      {a.ouverte && !a.enLigne && <span className={cn(PASTILLE, "bg-[#fde047] text-[#3f2d00]")}>🙈 Masquée</span>}
                      {a.vip && <span className={cn(PASTILLE, "border border-text bg-ink text-text")}>⭐ VIP · lien seulement</span>}
                    </span>
                  </div>
                  <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-text">
                    <span>📅 {a.date ? formatDateShort(a.date) : "Date à préciser"}</span>
                    {a.lieu && <span className="min-w-0 break-words">📍 {a.lieu}</span>}
                  </p>
                  {accesCandidatures && (
                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                      <span className="flex items-baseline gap-1.5 text-sm text-text">
                        <strong className={cn("text-2xl font-bold leading-none tabular-nums", a.total === 0 && "text-text-muted")}>{a.total}</strong>
                        candidature{a.total > 1 ? "s" : ""}
                      </span>
                      {a.aTrier > 0 ? (
                        <span className={cn(PASTILLE, "bg-coral text-ink")}>📥 {a.aTrier} à trier</span>
                      ) : (
                        a.total > 0 && <span className="text-xs text-text-muted">tout est trié</span>
                      )}
                    </div>
                  )}
                </Link>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
