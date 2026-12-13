"use client";

import Link from "@/components/ui/lien";
import { useMemo, useState } from "react";
import { Input } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { formatDateShort } from "@/lib/format-date";
import { setCurrentProjet } from "@/lib/projet-context";
import {
  TITRES_MOMENT,
  filtrerProjets,
  rangerProjets,
  type Moment,
  type ProjetCarte,
} from "@/lib/projets/rangement";
import { POLICES_TITRE, POLICE_TITRE_DEFAUT, classeTitreProjet } from "@/components/projets/polices-titre";
import { ImageProjetModifiable } from "@/components/projets/image-projet-modifiable";

// Page Projets (10/12/2026) : une carte par projet, avec son image (ou le logo de la production), rangées par moment
// du tournage. Recherche et filtres s'appliquent tout de suite, sans bouton « Filtrer ».
export function GrilleProjets({ projets, aujourdhui }: { projets: ProjetCarte[]; aujourdhui: string }) {
  const [recherche, setRecherche] = useState("");
  const [type, setType] = useState<string | null>(null);
  const [archives, setArchives] = useState(false);

  const actifs = useMemo(() => projets.filter((p) => !p.archive), [projets]);
  const nbArchives = projets.length - actifs.length;
  const types = useMemo(() => {
    const compte = new Map<string, number>();
    for (const p of actifs) if (p.type) compte.set(p.type, (compte.get(p.type) ?? 0) + 1);
    return [...compte.entries()].sort((a, b) => a[0].localeCompare(b[0], "fr"));
  }, [actifs]);

  const groupes = useMemo(() => {
    const visibles = filtrerProjets(archives ? projets : actifs, { recherche, type });
    return rangerProjets(visibles, aujourdhui);
  }, [projets, actifs, archives, recherche, type, aujourdhui]);
  const nbVisibles = groupes.reduce((n, g) => n + g.projets.length, 0);
  const filtre = recherche.trim() !== "" || type !== null;

  const bouton = (actif: boolean) =>
    cn(
      "rounded-full border-2 px-4 py-2 text-sm font-semibold transition-colors",
      actif ? "border-text bg-coral text-ink" : "border-border-strong bg-ink text-text hover:border-text"
    );

  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-ink-raised p-4 lg:flex-row lg:items-center">
        <Input
          aria-label="Chercher un projet"
          placeholder="🔍 Chercher : nom, réalisation, production, lieu…"
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
          className="lg:max-w-sm"
        />
        {types.length > 1 && (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Type de projet">
            <button type="button" className={bouton(type === null)} aria-pressed={type === null} onClick={() => setType(null)}>
              Tous · {actifs.length}
            </button>
            {types.map(([t, n]) => (
              <button key={t} type="button" className={bouton(type === t)} aria-pressed={type === t} onClick={() => setType(type === t ? null : t)}>
                {t} · {n}
              </button>
            ))}
          </div>
        )}
        {nbArchives > 0 && (
          <button
            type="button"
            className={cn(bouton(archives), "lg:ml-auto")}
            aria-pressed={archives}
            onClick={() => setArchives((v) => !v)}
          >
            📦 {archives ? "Archivés affichés" : "Voir les archivés"} · {nbArchives}
          </button>
        )}
      </div>

      {nbVisibles === 0 && (
        <div className="rounded-2xl border border-border bg-ink-raised px-6 py-10 text-center text-sm text-text-muted">
          {projets.length === 0 ? "Aucun projet pour l’instant." : "Aucun projet ne correspond."}
          {filtre && (
            <button
              type="button"
              className="ml-3 rounded-full border border-border-strong bg-ink px-3 py-1 text-xs font-semibold text-text hover:border-text"
              onClick={() => {
                setRecherche("");
                setType(null);
              }}
            >
              Tout réafficher
            </button>
          )}
        </div>
      )}

      {groupes.map((g) => (
        <section key={g.moment} className="flex flex-col gap-4" aria-label={TITRES_MOMENT[g.moment].titre}>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b-2 border-border-strong pb-2">
            <h2 className="text-xl font-bold text-text">{TITRES_MOMENT[g.moment].titre}</h2>
            <span className="rounded-full bg-text px-2.5 py-0.5 text-xs font-bold text-ink">{g.projets.length}</span>
            <span className="text-sm text-text-muted">{TITRES_MOMENT[g.moment].aide}</span>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {g.projets.map((p, i) => (
              <CarteProjet key={p.id} projet={p} moment={g.moment} libelleMoment={p.libelleMoment} rang={i} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

const PASTILLE_MOMENT: Record<Moment, string> = {
  tournage: "bg-turquoise text-white",
  preparation: "bg-[#4c3a78] text-white",
  termine: "bg-ink-raised-2 text-text",
  archive: "bg-ink-raised-2 text-text-muted",
};

// Exportée : le tableau de bord montre ses projets en cours avec la même carte.
export function CarteProjet({
  projet: p,
  moment,
  libelleMoment,
  rang,
  compacte = false,
}: {
  projet: ProjetCarte;
  moment: Moment;
  libelleMoment: string;
  rang: number;
  // Tableau de bord : carte plus petite (image moins haute, titre et chiffres réduits, production non répétée).
  compacte?: boolean;
}) {
  const dates = p.date_debut
    ? `${formatDateShort(p.date_debut)}${p.date_fin && p.date_fin !== p.date_debut ? ` → ${formatDateShort(p.date_fin)}` : ""}`
    : null;
  const production = [p.societe_production, p.diffuseur].filter(Boolean).join(" · ");
  const lienAction =
    cn(
      "inline-flex flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-full border-2 border-border-strong bg-ink font-semibold text-text transition-colors hover:border-text hover:bg-ink-raised",
      compacte ? "px-2 py-1.5 text-xs" : "px-3 py-2 text-sm"
    );

  return (
    <article
      className={cn(
        "carte-survol carte-cascade flex flex-col overflow-hidden rounded-2xl border-2 border-border-strong bg-ink shadow-sm",
        moment === "archive" && "opacity-80"
      )}
      style={{ "--rang": Math.min(rang, 8) } as React.CSSProperties}
    >
      <ImageProjetModifiable
        projetId={p.id}
        nom={p.nom}
        image={p.image}
        couleur={p.couleur}
        href={`/projets/${p.id}`}
        sizes={compacte ? "(min-width: 1280px) 23vw, (min-width: 1024px) 31vw, (min-width: 640px) 46vw, 92vw" : "(min-width: 1280px) 30vw, (min-width: 640px) 46vw, 92vw"}
        className={compacte ? "aspect-[5/2]" : "aspect-[16/9]"}
      >
        {p.type && <span className="rounded-full bg-text px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-ink">{p.type}</span>}
        {p.confidentiel && <span className="rounded-full bg-coral px-2.5 py-1 text-xs font-bold text-ink">🔒 Confidentiel</span>}
      </ImageProjetModifiable>

      <div className={cn("flex flex-1 flex-col", compacte ? "gap-2.5 p-4" : "gap-3 p-5")}>
        <div className="flex flex-col gap-1">
          <Link href={`/projets/${p.id}`} className={cn("break-words text-text hover:text-coral", compacte ? `${POLICES_TITRE[POLICE_TITRE_DEFAUT].famille} text-3xl leading-none` : classeTitreProjet("moyen"))}>
            {p.nom}
          </Link>
          {p.confidentiel && p.nom_code && <p className="text-xs font-semibold text-text">Nom de code : {p.nom_code}</p>}
          {!compacte && production && <p className="text-sm font-medium text-text">{production}</p>}
          {!compacte && p.realisateur && <p className="text-sm text-text-muted">Réalisation : {p.realisateur}</p>}
        </div>

        <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-1.5 text-text", compacte ? "text-xs" : "text-sm")}>
          <span className={cn("rounded-full px-3 py-1 text-xs font-bold", PASTILLE_MOMENT[moment])}>{libelleMoment}</span>
          {dates && <span>📅 {dates}</span>}
          {p.lieu && <span>📍 {p.lieu}</span>}
        </div>

        <dl className="mt-auto grid grid-cols-3 gap-2 text-center">
          {[
            { n: p.annoncesEnLigne, un: "annonce en ligne", plusieurs: "annonces en ligne" },
            { n: p.roles, un: "rôle au casting", plusieurs: "rôles au casting" },
            { n: p.journeesAVenir, un: "journée à venir", plusieurs: "journées à venir" },
          ].map((c) => (
            <div key={c.un} className={cn("rounded-xl border border-border px-2", compacte ? "py-1.5" : "py-2", c.n > 0 ? "bg-ink-raised" : "bg-ink")}>
              <dd className={cn("font-bold leading-none", compacte ? "text-xl" : "text-2xl", c.n > 0 ? "text-text" : "text-text-muted")}>{c.n}</dd>
              <dt className="mt-1 text-[11px] font-medium leading-tight text-text-muted">{c.n > 1 ? c.plusieurs : c.un}</dt>
            </div>
          ))}
        </dl>

        <div className={cn("flex flex-wrap", compacte ? "gap-1.5" : "gap-2")}>
          <Link href={`/candidatures?projet_id=${p.id}`} className={lienAction}>
            📣 Annonces
          </Link>
          <form action={setCurrentProjet.bind(null, p.id, "/casting")} className="flex flex-1">
            <button type="submit" className={lienAction}>
              🎭 Casting
            </button>
          </form>
          <form action={setCurrentProjet.bind(null, p.id, "/bookings")} className="flex flex-1">
            <button type="submit" className={lienAction}>
              🎬 Bookings
            </button>
          </form>
        </div>
      </div>
    </article>
  );
}
