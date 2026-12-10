import { Card } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { aujourdhuiIsoParis, formatDateShort } from "@/lib/format-date";
import { setCurrentProjet } from "@/lib/projet-context";
import { chargerCartesProjets } from "@/lib/projets/cartes";
import { TITRES_MOMENT, rangerProjets, type Moment } from "@/lib/projets/rangement";
import type { Projet } from "@/lib/projets/types";
import { createAdminClient } from "@/lib/supabase/admin";
import { classeTitreProjet } from "@/components/projets/polices-titre";
import { VisuelProjet, fondVisuelProjet } from "@/components/projets/visuel-projet";

const PASTILLE_MOMENT: Record<Moment, string> = {
  tournage: "bg-turquoise text-white",
  preparation: "bg-[#4c3a78] text-white",
  termine: "bg-ink-raised-2 text-text",
  archive: "bg-ink-raised-2 text-text-muted",
};

// Choix du projet actif (Bookings, Casting, Essayages…) : une carte par projet, avec son image, rangées par moment du
// tournage comme sur la page Projets (10/12/2026). Toute la carte est le bouton.
export async function ProjetPicker({
  projets,
  redirectTo = "/bookings",
  sectionLabel = "Bookings",
}: {
  // Projets déjà filtrés par la page (ceux auxquels la personne a accès).
  projets: { id: string; nom: string; confidentiel: boolean }[];
  redirectTo?: string;
  sectionLabel?: string;
}) {
  const supabase = createAdminClient();
  const aujourdhui = aujourdhuiIsoParis();
  const ids = projets.map((p) => p.id);
  const { data } = ids.length
    ? await supabase.from("projets").select("*").in("id", ids).returns<Projet[]>()
    : { data: [] as Projet[] };
  const cartes = await chargerCartesProjets(supabase, data ?? [], aujourdhui, { chiffres: false });
  const groupes = rangerProjets(cartes, aujourdhui);

  return (
    <div className="flex flex-col gap-7">
      <div>
        <h1 className="text-3xl font-semibold">Sur quel projet veux-tu travailler ?</h1>
        <p className="mt-1 text-text-muted">
          Ce projet reste actif dans {sectionLabel} tant que tu n&apos;en changes pas — pour ne pas mélanger
          plusieurs tournages en cours.
        </p>
      </div>

      {cartes.length === 0 ? (
        <Card className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-text-muted">Crée d&apos;abord un projet pour pouvoir booker.</p>
          <ButtonLink href="/projets/nouveau">+ Nouveau projet</ButtonLink>
        </Card>
      ) : (
        groupes.map((g) => (
          <section key={g.moment} className="flex flex-col gap-4" aria-label={TITRES_MOMENT[g.moment].titre}>
            {groupes.length > 1 && (
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b-2 border-border-strong pb-2">
                <h2 className="text-xl font-bold text-text">{TITRES_MOMENT[g.moment].titre}</h2>
                <span className="rounded-full bg-text px-2.5 py-0.5 text-xs font-bold text-ink">{g.projets.length}</span>
              </div>
            )}
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {g.projets.map((p, i) => {
                const dates = p.date_debut
                  ? `${formatDateShort(p.date_debut)}${p.date_fin && p.date_fin !== p.date_debut ? ` → ${formatDateShort(p.date_fin)}` : ""}`
                  : null;
                return (
                  <form key={p.id} action={setCurrentProjet.bind(null, p.id, redirectTo)} className="flex">
                    <button
                      type="submit"
                      aria-label={`Travailler sur ${p.nom}`}
                      className="carte-survol carte-cascade flex w-full flex-col overflow-hidden rounded-2xl border-2 border-border-strong bg-ink text-left"
                      style={{ "--rang": Math.min(i, 8) } as React.CSSProperties}
                    >
                      <span
                        className="relative block aspect-[16/9] w-full overflow-hidden"
                        style={{ backgroundColor: fondVisuelProjet(p.nom, p.image, p.couleur) }}
                      >
                        <VisuelProjet nom={p.nom} image={p.image} sizes="(min-width: 1280px) 23vw, (min-width: 640px) 46vw, 92vw" />
                        <span className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                          {p.type && (
                            <span className="rounded-full bg-text px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-ink">{p.type}</span>
                          )}
                          {p.confidentiel && <span className="rounded-full bg-coral px-2.5 py-1 text-xs font-bold text-ink">🔒 Confidentiel</span>}
                        </span>
                      </span>
                      <span className="flex flex-1 flex-col gap-2 p-4">
                        <span className={cn("break-words text-text", classeTitreProjet("moyen"))}>{p.nom}</span>
                        <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-text">
                          <span className={cn("rounded-full px-3 py-1 text-xs font-bold", PASTILLE_MOMENT[g.moment])}>{p.libelleMoment}</span>
                          {dates && <span>📅 {dates}</span>}
                          {p.lieu && <span>📍 {p.lieu}</span>}
                        </span>
                        <span className="mt-auto pt-1 text-sm font-semibold text-coral">Choisir ce projet →</span>
                      </span>
                    </button>
                  </form>
                );
              })}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
