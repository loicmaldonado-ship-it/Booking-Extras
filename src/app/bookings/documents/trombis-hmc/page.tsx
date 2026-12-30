import { createAdminClient } from "@/lib/supabase/admin";
import { getPhotosDocumentsProjet } from "@/lib/documents/photos-projet";
import { getConfirmedBookings } from "@/lib/documents/data";
import { PrintSheet } from "@/components/documents/print-sheet";
import { PrintButton } from "@/components/documents/print-button";
import { DownloadPdfButton } from "@/components/documents/download-pdf-button";
import { FieldsToggle } from "@/components/documents/fields-toggle";
import { TrombiGrid } from "@/components/documents/trombi-grid";
import { feuillesTrombi, remplirFeuilles } from "@/components/documents/trombi-feuille";
import { DocumentLetterhead } from "@/components/documents/letterhead";
import { getDocumentTemplate } from "@/lib/documents/templates";
import { BackToJournee } from "@/components/documents/back-to-journee";
import { parseFields, parseIds, type DocumentField } from "@/lib/documents/fields";
import { buildFixedOrderTrombiItems, type TrombiItem } from "@/lib/documents/trombi";
import { couplesDuProjet } from "@/lib/bookings/couples";
import { formatDateLong } from "@/lib/format-date";
import { requireProjetAccess } from "@/lib/auth/session";

// Trombi de préparation HMC (habillage/maquillage/coiffure) : triage fixe
// par heure de convocation puis cachet puis fonction (pas de tri manuel —
// c'est l'ordre de passage attendu par l'équipe HMC), avec 3 cases à cocher
// par profil pour pointer le passage de chacun.
const DEFAULT_FIELDS: DocumentField[] = ["fonction", "sexe", "age"];

export default async function TrombisHmcPage({
  searchParams,
}: {
  searchParams: Promise<{
    projet_id?: string;
    date?: string;
    fields?: string | string[];
    booking_ids?: string;
  }>;
}) {
  const { projet_id, date, fields, booking_ids } = await searchParams;
  await requireProjetAccess(projet_id);

  if (!projet_id || !date) {
    return <p className="text-text-muted">Choisis un projet et une date.</p>;
  }

  const selectedFields = fields === undefined ? new Set(DEFAULT_FIELDS) : parseFields(fields);
  const selectedIds = parseIds(booking_ids);

  const supabase = createAdminClient();
  const [{ data: projet }, allBookings, couples] = await Promise.all([
    supabase.from("projets").select("nom, realisateur, societe_production").eq("id", projet_id).single(),
    getConfirmedBookings(projet_id, date),
    couplesDuProjet(projet_id),
  ]);

  const bookings = selectedIds ? allBookings.filter((b) => selectedIds.has(b.id)) : allBookings;
  const documentTemplate = await getDocumentTemplate(supabase, projet_id);

  const photosByFigurant = await getPhotosDocumentsProjet(projet_id, bookings.map((b) => b.figurant.id));
  const items: TrombiItem[] = buildFixedOrderTrombiItems(bookings, couples);
  // Chaque profil a en plus la ligne de cases H/M/C à cocher — un peu plus
  // haut que le trombi standard, marge de sécurité réduite en conséquence.
  // 2 rangées par feuille, comme avant : les cases H / M / C se cochent à la main, on garde de la place.
  const { pages, format, suites } = feuillesTrombi(
    (lignes) => remplirFeuilles(items, (i) => i.headerLabel, lignes),
    (i) => i.headerLabel,
    { champs: selectedFields.size + (items.some((i) => i.couple) ? 1 : 0), supplement: 16, lignesMax: 2 }
  );

  return (
    <div className="flex flex-col gap-4">
      <BackToJournee projetId={projet_id} date={date} />

      <div className="print-hide flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Trombi HMC</h1>
        <div className="flex flex-wrap gap-3">
          <DownloadPdfButton filename={`trombi-hmc-${date}.pdf`} orientation="landscape" />
          <PrintButton />
        </div>
      </div>

      <FieldsToggle
        projetId={projet_id}
        date={date}
        selected={selectedFields}
        extraHidden={{ booking_ids }}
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
          <p className="py-6 text-center text-gray-500">Aucun booking confirmé pour cette journée.</p>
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

          <TrombiGrid
            items={page}
            selectedFields={selectedFields}
            photosByFigurant={photosByFigurant}
            projetId={projet_id}
            format={format}
            suite={suites[pageIndex]}
            showHmc
          />
        </PrintSheet>
      ))}
    </div>
  );
}
