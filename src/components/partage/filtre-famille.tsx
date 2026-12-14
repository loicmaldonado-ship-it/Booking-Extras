import Link from "@/components/ui/lien";
import { adresseDocument } from "@/lib/partage/data";
import { FAMILLES, LIBELLE_FAMILLE, familleCachet, type FamilleCachet } from "@/lib/documents/ordre";
import { t, type Lang } from "@/lib/i18n/partage";
import { cn } from "@/lib/cn";

const PASTILLE = "rounded-full border-2 px-4 py-2 text-sm font-semibold transition-colors";
const ACTIVE = "border-text bg-coral text-ink";
const REPOS = "border-border-strong bg-ink text-text hover:border-text";

// En haut du trombi et des fiches mensuration d'un lien (14/12/2026, demande de Loïc) : une rangée de boutons pour ne
// garder qu'une catégorie — silhouettes, doublures ou figurant·es — à l'écran comme dans le PDF téléchargé. Chaque
// bouton dit combien de personnes il contient ; celui qui est choisi porte une coche (jamais la couleur seule).
// Absente quand la journée n'a qu'une catégorie. Jamais imprimée.
export function FiltreFamille({
  token,
  doc,
  date,
  cachets,
  actif,
  lang,
  apercu = false,
}: {
  token: string;
  doc: "trombis" | "fiches";
  date: string;
  // Le cachet de chaque personne confirmée de la journée.
  cachets: (string | null)[];
  actif: FamilleCachet | null;
  lang: Lang;
  apercu?: boolean;
}) {
  const comptes = FAMILLES.map((famille) => ({ famille, n: cachets.filter((c) => familleCachet(c) === famille).length })).filter((c) => c.n > 0);
  if (comptes.length < 2 && !actif) return null;
  const choix: { famille: FamilleCachet | null; libelle: string }[] = [
    { famille: null, libelle: `${t(lang, "tout")} (${cachets.length})` },
    ...comptes.map((c) => ({ famille: c.famille as FamilleCachet | null, libelle: `${LIBELLE_FAMILLE[c.famille][lang]} (${c.n})` })),
  ];
  return (
    <nav className="print-hide flex flex-wrap items-center gap-2" aria-label={t(lang, "categorie")}>
      <span className="text-sm font-semibold text-text">{t(lang, "categorie")} :</span>
      {choix.map((c) => (
        <Link
          key={c.famille ?? "tout"}
          href={adresseDocument(token, doc, date, lang, apercu, false, { famille: c.famille })}
          aria-current={c.famille === actif ? "page" : undefined}
          className={cn(PASTILLE, c.famille === actif ? ACTIVE : REPOS)}
        >
          {c.famille === actif ? "✓ " : ""}
          {c.libelle}
        </Link>
      ))}
    </nav>
  );
}
