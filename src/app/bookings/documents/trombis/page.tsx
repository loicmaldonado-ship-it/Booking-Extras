import { createAdminClient } from "@/lib/supabase/admin";
import { getPhotosDocumentsProjet } from "@/lib/documents/photos-projet";
import { getConfirmedBookings } from "@/lib/documents/data";
import { PrintSheet } from "@/components/documents/print-sheet";
import { PrintButton } from "@/components/documents/print-button";
import { DownloadPdfButton } from "@/components/documents/download-pdf-button";
import { FieldsToggle } from "@/components/documents/fields-toggle";
import { SortChips } from "@/components/documents/sort-chips";
import { TrombiGrid } from "@/components/documents/trombi-grid";
import { feuillesTrombi, remplirFeuilles } from "@/components/documents/trombi-feuille";
import { DocumentLetterhead } from "@/components/documents/letterhead";
import { getDocumentTemplate } from "@/lib/documents/templates";
import { BackToJournee } from "@/components/documents/back-to-journee";
import { parseFields, parseIds } from "@/lib/documents/fields";
import { parseDocSort } from "@/lib/documents/sort";
import { buildTrombiItems, type TrombiItem } from "@/lib/documents/trombi";
import { libelleGroupe, libelleTotal, recapGroupes } from "@/lib/documents/trombi-compteurs";
import { couplesDuProjet } from "@/lib/bookings/couples";
import { formatDateLong } from "@/lib/format-date";
import { requireProjetAccess } from "@/lib/auth/session";
import { parseDocStatut } from "@/lib/documents/statuts";
import { StatutChips } from "@/components/documents/statut-chips";

export default async function TrombisPage({
  searchParams,
}: {
  searchParams: Promise<{
    projet_id?: string;
    date?: string;
    fields?: string | string[];
    booking_ids?: string;
    sort?: string | string[];
    statut?: string;
  }>;
}) {
  const { projet_id, date, fields, booking_ids, sort, statut } = await searchParams;
  await requireProjetAccess(projet_id);

  if (!projet_id || !date) {
    return <p className="text-text-muted">Choisis un projet et une date.</p>;
  }

  const selectedFields = parseFields(fields);
  const selectedIds = parseIds(booking_ids);
  const docSort = parseDocSort(sort);
  const docStatut = parseDocStatut(statut, !!booking_ids);

  const supabase = createAdminClient();
  const [{ data: projet }, allBookings, couples] = await Promise.all([
    supabase.from("projets").select("nom, realisateur, societe_production").eq("id", projet_id).single(),
    getConfirmedBookings(projet_id, date, docStatut.statuts),
    couplesDuProjet(projet_id),
  ]);

  const bookings = selectedIds ? allBookings.filter((b) => selectedIds.has(b.id)) : allBookings;
  const documentTemplate = await getDocumentTemplate(supabase, projet_id);

  const photosByFigurant = await getPhotosDocumentsProjet(projet_id, bookings.map((b) => b.figurant.id));
  const items: TrombiItem[] = buildTrombiItems(bookings, docSort, couples);
  const recap = recapGroupes(items);
  // Couples entiers dans le document (les deux personnes y sont) : une ligne « 👫 avec … » de plus sous chaque nom.
  const enCouple = items.filter((i) => i.couple).length;
  const { pages, format, suites } = feuillesTrombi(
    (lignes) => remplirFeuilles(items, (i) => i.headerLabel, lignes),
    (i) => i.headerLabel,
    { champs: selectedFields.size + (items.some((i) => i.couple) ? 1 : 0) }
  );

  return (
    <div className="flex flex-col gap-4">
      <BackToJournee projetId={projet_id} date={date} />

      <div className="print-hide flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Trombis</h1>
        <div className="flex flex-wrap gap-3">
          <DownloadPdfButton filename={`trombis-${date}.pdf`} orientation="landscape" />
          <PrintButton />
        </div>
      </div>

      <StatutChips baseParams={{ projet_id, date, fields, booking_ids, sort: docSort }} current={docStatut.key} />

      <SortChips
        baseParams={{ projet_id, date, fields, booking_ids, statut: docStatut.key }}
        current={docSort}
      />

      {/* Compteurs (30/12/2026) : le total, puis chaque groupe du tri choisi — « Femme (12) · Homme (4) ». Les mêmes
          nombres sont écrits sur les feuilles, à côté du titre de chaque groupe. */}
      {items.length > 0 && (
        <p className="print-hide flex flex-wrap items-center gap-x-2 gap-y-1 rounded-2xl border border-border bg-ink-raised px-4 py-3 text-sm text-text">
          <strong className="font-bold">{libelleTotal(items.length)}</strong>
          {recap.map((g) => (
            <span key={g.label} className="rounded-full border border-border-strong bg-ink px-2.5 py-0.5 text-xs font-semibold">
              {libelleGroupe(g.label, g.nombre)}
            </span>
          ))}
          {enCouple > 1 && (
            <span className="rounded-full border border-border-strong bg-ink px-2.5 py-0.5 text-xs font-semibold">
              👫 {Math.floor(enCouple / 2)} couple{enCouple >= 4 ? "s" : ""}
            </span>
          )}
        </p>
      )}

      <FieldsToggle
        projetId={projet_id}
        date={date}
        selected={selectedFields}
        extraHidden={{ booking_ids, sort: docSort, statut: docStatut.key }}
      />

      {pages.length === 0 && (
        <PrintSheet orientation="landscape">
          <DocumentLetterhead
            societe={projet?.societe_production ?? null}
            filmNom={projet?.nom ?? ""}
            dateLabel={formatDateLong(date)}
            realisateur={projet?.realisateur}
            logoUrl={documentTemplate.logoUrl}
            accentColor={documentTemplate.accentColor}
          />
          <p className="py-6 text-center text-gray-500">Aucune personne ({docStatut.label.toLowerCase()}) pour cette journée.</p>
        </PrintSheet>
      )}

      {pages.map((page, pageIndex) => (
        <PrintSheet
          key={pageIndex}
          orientation="landscape"
          fixedHeight
          className="break-after-page print:break-after-page"
          pageLabel={pages.length > 1 ? `${pageIndex + 1} / ${pages.length}` : undefined}
        >
          <DocumentLetterhead
            societe={projet?.societe_production ?? null}
            filmNom={projet?.nom ?? ""}
            dateLabel={formatDateLong(date)}
            realisateur={projet?.realisateur}
            logoUrl={documentTemplate.logoUrl}
            accentColor={documentTemplate.accentColor}
          />

          <TrombiGrid items={page} selectedFields={selectedFields} photosByFigurant={photosByFigurant} projetId={projet_id} format={format} suite={suites[pageIndex]} />
        </PrintSheet>
      ))}
    </div>
  );
}
