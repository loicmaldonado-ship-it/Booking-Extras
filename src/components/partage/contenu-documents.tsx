import Link from "next/link";
import { Card, Badge } from "@/components/ui/card";
import { adresseDocument, type DocumentsShareContext } from "@/lib/partage/data";
import { getJournees } from "@/lib/bookings/journees";
import { formatDateShort } from "@/lib/format-date";
import { sortiesDuProjet, type SortiesProjet } from "@/lib/bookings/sorties";
import { t, type Lang } from "@/lib/i18n/partage";

// Journées d'un lien Documents, avec leurs trombis et fiches mensuration. Même contenu sur la page du lien Documents
// et dans l'onglet « Trombis et fiches » du lien costume.
export async function ContenuDocuments({ token, share, lang, apercu = false }: { token: string; share: DocumentsShareContext; lang: Lang; apercu?: boolean }) {
  const { projet, dateLock } = share;
  const [journees, sorties] = await Promise.all([dateLock ? [] : getJournees(projet.id), sortiesDuProjet(projet.id)]);

  return (
    <>
      {dateLock && (
        <Card className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-medium">{formatDateShort(dateLock)}</p>
          <div className="flex gap-3">
            <Link
              href={adresseDocument(token, "trombis", dateLock, lang, apercu)}
              className="rounded-full border-2 border-border-strong bg-ink px-4 py-2 text-sm font-semibold text-text hover:border-text"
            >
              🖼️ {t(lang, "trombis")}
            </Link>
            <Link
              href={adresseDocument(token, "fiches", dateLock, lang, apercu)}
              className="rounded-full border-2 border-border-strong bg-ink px-4 py-2 text-sm font-semibold text-text hover:border-text"
            >
              📏 {t(lang, "fiches_mensuration")}
            </Link>
          </div>
          </div>
          <NeViennentPlus liste={sorties.nomsParDate.get(dateLock)} lang={lang} />
        </Card>
      )}

      {!dateLock && (
        <div className="flex flex-col gap-3">
          {journees.map((j) => (
            <Card key={j.id} className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-medium">{formatDateShort(j.date)}</p>
                <div className="mt-1 flex gap-2">
                  <Badge tone="turquoise">
                    {j.confirmes} {t(lang, j.confirmes > 1 ? "confirmes" : "confirme")}
                  </Badge>
                </div>
              </div>
              <div className="flex gap-3">
                <Link
                  href={adresseDocument(token, "trombis", j.date, lang, apercu)}
                  className="rounded-full border-2 border-border-strong bg-ink px-4 py-2 text-sm font-semibold text-text hover:border-text"
                >
                  🖼️ {t(lang, "trombis")}
                </Link>
                <Link
                  href={adresseDocument(token, "fiches", j.date, lang, apercu)}
                  className="rounded-full border-2 border-border-strong bg-ink px-4 py-2 text-sm font-semibold text-text hover:border-text"
                >
                  📏 {t(lang, "fiches_mensuration")}
                </Link>
              </div>
              </div>
              <NeViennentPlus liste={sorties.nomsParDate.get(j.date)} lang={lang} />
            </Card>
          ))}
          {journees.length === 0 && <p className="text-sm text-text-muted">{t(lang, "aucune_journee")}</p>}
        </div>
      )}
    </>
  );
}

// Jour d'un horodatage, vu de Paris (et non en UTC : un changement fait à 0 h 30 serait daté de la veille).
const jourParis = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });

// Confirmé·es puis annulé·es, désisté·es ou retiré·es de la journée : la trace reste, pour ne plus les contacter.
// Toujours écrit en toutes lettres (jamais la couleur seule).
export function NeViennentPlus({ liste, lang }: { liste: SortiesProjet["nomsParDate"] extends Map<string, infer L> ? L | undefined : never; lang: Lang }) {
  if (!liste || liste.length === 0) return null;
  return (
    <div className="rounded-xl border-2 border-border-strong bg-ink px-3 py-2 text-sm text-text">
      <p className="font-bold">
        ⛔ {t(lang, liste.length > 1 ? "ne_viennent_plus" : "ne_vient_plus")} ({liste.length})
      </p>
      <ul className="mt-1 flex flex-col gap-0.5">
        {liste.map((s) => (
          <li key={s.figurantId}>
            <span className="font-semibold line-through decoration-2">{s.nom}</span> — {t(lang, `sortie_${s.motif}`)}{" "}
            <span className="text-text-muted">{t(lang, "le_date", { date: formatDateShort(jourParis(s.le)) })}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
