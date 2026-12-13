import Link from "@/components/ui/lien";
import { getJournees } from "@/lib/bookings/journees";
import { sortiesDuProjet } from "@/lib/bookings/sorties";
import { formatDateShort } from "@/lib/format-date";
import { adresseDocument, adresseJournee, type DocumentsShareContext } from "@/lib/partage/data";
import { t, type Lang } from "@/lib/i18n/partage";
import { cn } from "@/lib/cn";
import { OngletsCostume } from "@/components/partage/onglets-costume";
import { NeViennentPlus } from "@/components/partage/contenu-documents";

const PASTILLE = "rounded-full border-2 px-4 py-2 text-sm font-semibold transition-colors";
const ACTIVE = "border-text bg-coral text-ink";
const REPOS = "border-border-strong bg-ink text-text hover:border-text";

// En haut des trombis et des fiches mensuration d'un lien (Documents ou costume) : on reste sur la même page et on
// passe d'une journée à l'autre, du trombi aux fiches, par des onglets — plus de page à part. Jamais imprimé.
export async function OngletsDocuments({
  token,
  share,
  date,
  actif,
  lang,
  apercu = false,
  famille = null,
}: {
  token: string;
  share: DocumentsShareContext;
  date: string;
  actif: "trombis" | "fiches";
  lang: Lang;
  apercu?: boolean;
  // Catégorie affichée (silhouettes, doublures, figurant·es) : gardée d'une journée et d'un document à l'autre.
  famille?: string | null;
}) {
  const { projet, dateLock } = share;
  const [journees, sorties] = await Promise.all([dateLock ? [] : getJournees(projet.id), sortiesDuProjet(projet.id)]);

  return (
    <div className="print-hide flex flex-col gap-4">
      {share.costume && <OngletsCostume token={token} projetId={projet.id} actif="documents" lang={lang} apercu={apercu} />}

      <nav className="flex flex-wrap items-center gap-2" aria-label={t(lang, "journees_tournage")}>
        <Link href={adresseJournee(token, date, share.costume, lang, apercu)} className={cn(PASTILLE, REPOS)}>
          {t(lang, "retour_journees")}
        </Link>
        {journees.map((j) => (
          <Link
            key={j.id}
            href={adresseDocument(token, actif, j.date, lang, apercu, false, { famille })}
            aria-current={j.date === date ? "page" : undefined}
            className={cn(PASTILLE, j.date === date ? ACTIVE : REPOS)}
          >
            {formatDateShort(j.date)} · {j.confirmes} {t(lang, j.confirmes > 1 ? "confirmes" : "confirme")}
          </Link>
        ))}
      </nav>

      <nav className="flex flex-wrap gap-2" aria-label="Documents">
        {(["trombis", "fiches"] as const).map((doc) => (
          <Link
            key={doc}
            href={adresseDocument(token, doc, date, lang, apercu, false, { famille })}
            aria-current={doc === actif ? "page" : undefined}
            className={cn(PASTILLE, doc === actif ? ACTIVE : REPOS)}
          >
            {doc === "trombis" ? "🖼️" : "📏"} {t(lang, doc === "trombis" ? "trombis" : "fiches_mensuration")}
          </Link>
        ))}
      </nav>

      <NeViennentPlus liste={sorties.nomsParDate.get(date)} lang={lang} />
    </div>
  );
}
