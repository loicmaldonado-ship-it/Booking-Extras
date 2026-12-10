"use client";

import Link from "next/link";
import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Image from "@/components/ui/image";
import { Input } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { formatDateShort } from "@/lib/format-date";
import { ACCEPT_IMAGES, prepareImage } from "@/lib/media/compress-image";
import { setCurrentProjet } from "@/lib/projet-context";
import { updateProjetImage } from "@/lib/projets/image-actions";
import {
  TITRES_MOMENT,
  filtrerProjets,
  fondProjet,
  initialesProjet,
  rangerProjets,
  type Moment,
  type ProjetCarte,
} from "@/lib/projets/rangement";
import { classeTitreProjet } from "@/components/projets/polices-titre";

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

function CarteProjet({
  projet: p,
  moment,
  libelleMoment,
  rang,
}: {
  projet: ProjetCarte;
  moment: Moment;
  libelleMoment: string;
  rang: number;
}) {
  const router = useRouter();
  const fichier = useRef<HTMLInputElement>(null);
  const [envoi, startEnvoi] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  const [depot, setDepot] = useState(false);

  function envoyer(f: File | undefined) {
    if (!f) return;
    setErreur(null);
    startEnvoi(async () => {
      const prepare = await prepareImage(f);
      if ("error" in prepare) {
        setErreur(prepare.error);
        return;
      }
      const fd = new FormData();
      fd.set("photo", prepare.file);
      const r = await updateProjetImage(p.id, fd);
      if (r?.error) setErreur(r.error);
      else router.refresh();
    });
  }

  const dates = p.date_debut
    ? `${formatDateShort(p.date_debut)}${p.date_fin && p.date_fin !== p.date_debut ? ` → ${formatDateShort(p.date_fin)}` : ""}`
    : null;
  const production = [p.societe_production, p.diffuseur].filter(Boolean).join(" · ");
  const lienAction =
    "inline-flex flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-full border-2 border-border-strong bg-ink px-3 py-2 text-sm font-semibold text-text transition-colors hover:border-text hover:bg-ink-raised";

  return (
    <article
      className={cn(
        "carte-survol carte-cascade flex flex-col overflow-hidden rounded-2xl border-2 border-border-strong bg-ink shadow-sm",
        moment === "archive" && "opacity-80"
      )}
      style={{ "--rang": Math.min(rang, 8) } as React.CSSProperties}
    >
      <div
        className={cn("zone-depot relative aspect-[16/9] overflow-hidden", depot && "zone-depot-active ring-4 ring-inset ring-coral")}
        style={{ backgroundColor: p.image?.cadrage === "logo" ? "#ffffff" : fondProjet(p.nom, p.couleur) }}
        onDragOver={(e) => {
          if (!e.dataTransfer.types.includes("Files")) return;
          e.preventDefault();
          setDepot(true);
        }}
        onDragLeave={() => setDepot(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDepot(false);
          envoyer(e.dataTransfer.files?.[0]);
        }}
      >
        <Link href={`/projets/${p.id}`} aria-label={`Ouvrir le projet ${p.nom}`} className="absolute inset-0 block">
          {p.image ? (
            <Image
              src={p.image.url}
              alt=""
              fill
              sizes="(min-width: 1280px) 30vw, (min-width: 640px) 46vw, 92vw"
              className={cn("image-carte", p.image.cadrage === "logo" ? "object-contain p-6" : "object-cover")}
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center">
              <span className={cn("select-none text-white/90", classeTitreProjet("grand"))}>{initialesProjet(p.nom)}</span>
            </span>
          )}
          {p.image?.cadrage !== "logo" && (
            <span className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/45 to-transparent" aria-hidden />
          )}
        </Link>

        <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap gap-1.5">
          {p.type && <span className="rounded-full bg-text px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-ink">{p.type}</span>}
          {p.confidentiel && <span className="rounded-full bg-coral px-2.5 py-1 text-xs font-bold text-ink">🔒 Confidentiel</span>}
        </div>

        <input
          ref={fichier}
          type="file"
          accept={ACCEPT_IMAGES}
          className="hidden"
          onChange={(e) => {
            envoyer(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          disabled={envoi}
          onClick={() => fichier.current?.click()}
          className="absolute bottom-3 right-3 rounded-full border-2 border-text bg-ink px-3 py-1 text-xs font-semibold text-text shadow-sm transition-colors hover:bg-ink-raised disabled:opacity-60"
        >
          {envoi ? "Envoi…" : p.image?.cadrage === "plein" ? "📷 Changer l’image" : "📷 Ajouter une image"}
        </button>
        {depot && (
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-ink/85 text-sm font-bold text-text">
            Dépose l’image ici
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-3 p-5">
        <div className="flex flex-col gap-1">
          <Link href={`/projets/${p.id}`} className={cn("break-words text-text hover:text-coral", classeTitreProjet("moyen"))}>
            {p.nom}
          </Link>
          {p.confidentiel && p.nom_code && <p className="text-xs font-semibold text-text">Nom de code : {p.nom_code}</p>}
          {production && <p className="text-sm font-medium text-text">{production}</p>}
          {p.realisateur && <p className="text-sm text-text-muted">Réalisation : {p.realisateur}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-text">
          <span className={cn("rounded-full px-3 py-1 text-xs font-bold", PASTILLE_MOMENT[moment])}>{libelleMoment}</span>
          {dates && <span>📅 {dates}</span>}
          {p.lieu && <span>📍 {p.lieu}</span>}
        </div>

        {erreur && (
          <p role="alert" className="text-sm text-danger">
            {erreur}
          </p>
        )}

        <dl className="mt-auto grid grid-cols-3 gap-2 text-center">
          {[
            { n: p.annoncesEnLigne, un: "annonce en ligne", plusieurs: "annonces en ligne" },
            { n: p.roles, un: "rôle au casting", plusieurs: "rôles au casting" },
            { n: p.journeesAVenir, un: "journée à venir", plusieurs: "journées à venir" },
          ].map((c) => (
            <div key={c.un} className={cn("rounded-xl border border-border px-2 py-2", c.n > 0 ? "bg-ink-raised" : "bg-ink")}>
              <dd className={cn("text-2xl font-bold leading-none", c.n > 0 ? "text-text" : "text-text-muted")}>{c.n}</dd>
              <dt className="mt-1 text-[11px] font-medium leading-tight text-text-muted">{c.n > 1 ? c.plusieurs : c.un}</dt>
            </div>
          ))}
        </dl>

        <div className="flex flex-wrap gap-2">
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
