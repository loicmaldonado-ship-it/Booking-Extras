import { formatDateShort, formatDateTime } from "@/lib/format-date";
import type { Parcours } from "@/lib/figurants/parcours-regles";

// « 🗂️ Parcours » de la fiche profil : « En bref » lisible d'un coup d'œil, puis une carte par projet, repliée. On
// déplie pour le fil daté, avec le nom de la personne de l'équipe à côté du geste quand la base le sait.
// Pas de script : des volets natifs (<details>). Rien ne passe par la seule couleur : chaque ligne a son pictogramme
// et son texte.
const quand = (iso: string) => (iso.length > 10 ? formatDateTime(iso) : formatDateShort(iso));

export function ParcoursProfil({ parcours, className, titreClassName }: { parcours: Parcours; className: string; titreClassName: string }) {
  const { enBref, projets } = parcours;
  return (
    <section className={className} aria-label="Parcours">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className={titreClassName}>🗂️ Parcours</h2>
        <span className="text-sm text-text-muted">ce que ce profil a fait chez nous, et qui de l&apos;équipe a fait quoi</span>
      </div>
      {projets.length === 0 ? (
        <p className="text-sm text-text-muted">Rien pour l&apos;instant : ni candidature, ni casting, ni journée dans tes projets.</p>
      ) : (
        <>
          <ul className="flex flex-wrap gap-2" aria-label="En bref">
            {enBref.map((ligne) => (
              <li key={ligne} className="rounded-md border border-border-strong bg-ink-raised px-2.5 py-1 text-sm font-semibold text-text">
                {ligne}
              </li>
            ))}
          </ul>
          <ul className="flex flex-col gap-2">
            {projets.map((p) => (
              <li key={p.id}>
                <details className="group rounded-xl border border-border-strong bg-ink">
                  <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 rounded-xl px-4 py-3 hover:bg-ink-raised [&::-webkit-details-marker]:hidden">
                    <span aria-hidden className="text-xs transition-transform group-open:rotate-90">▶</span>
                    <span className="text-base font-bold text-text">{p.nom}</span>
                    <span className="text-xs text-text-muted">
                      {p.debut === p.fin ? formatDateShort(p.debut) : `du ${formatDateShort(p.debut)} au ${formatDateShort(p.fin)}`}
                    </span>
                    <span className="flex min-w-0 basis-full flex-col gap-0.5 pl-6 text-sm text-text sm:basis-auto sm:pl-0">
                      {p.resume.map((r) => (
                        <span key={r}>{r}</span>
                      ))}
                    </span>
                    <span className="ml-auto shrink-0 rounded-md border border-border px-2 py-0.5 text-xs font-medium text-text-muted">
                      <span className="group-open:hidden">Voir le fil ({p.evenements.length})</span>
                      <span className="hidden group-open:inline">Replier</span>
                    </span>
                  </summary>
                  <ol className="flex flex-col border-t border-border px-4 py-2">
                    {p.evenements.map((e, i) => (
                      <li key={i} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 border-b border-border/60 py-1.5 text-sm last:border-b-0">
                        <span className="w-32 shrink-0 text-xs tabular-nums text-text-muted">{quand(e.quand)}</span>
                        <span className="min-w-0 flex-1 text-text">
                          <span aria-hidden>{e.picto} </span>
                          {e.texte}
                        </span>
                        {e.par && <span className="shrink-0 text-xs font-semibold text-text">par {e.par}</span>}
                      </li>
                    ))}
                  </ol>
                </details>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
