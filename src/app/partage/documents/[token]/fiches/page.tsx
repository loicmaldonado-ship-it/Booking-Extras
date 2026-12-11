import { Fragment } from "react";
import { getPhotosDocumentsProjet } from "@/lib/documents/photos-projet";
import {
  getConfirmedBookings,
  getProjetBookingDatesByFigurant,
  type FutureBooking,
  pickFichePhotos,
} from "@/lib/documents/data";
import { PrintSheet } from "@/components/documents/print-sheet";
import { PrintButton } from "@/components/documents/print-button";
import { DownloadPdfButton } from "@/components/documents/download-pdf-button";
import { FieldsToggle } from "@/components/documents/fields-toggle";
import { MensurationSheet } from "@/components/documents/mensuration-sheet";
import { DocumentLetterhead } from "@/components/documents/letterhead";
import { getDocumentTemplate } from "@/lib/documents/templates";
import { createAdminClient } from "@/lib/supabase/admin";
import { computeAge, parseFields, formatHeureConvocation, type DocumentField } from "@/lib/documents/fields";
import { formatDateShort, formatDateLong } from "@/lib/format-date";
import { resolveDocumentsShareToken } from "@/lib/partage/data";
import { OngletsDocuments } from "@/components/partage/onglets-documents";
import { rangerParCachetEtFonction } from "@/lib/documents/ordre";
import { commentairesProfilsDuLien, type CommentaireProfilDoc } from "@/lib/partage/suivi";
import { CommentairesProfilPartage } from "@/components/partage/commentaires-profil-partage";
import { projetNomPublic } from "@/lib/projets/types";
import { LangToggle } from "@/components/partage/lang-toggle";
import { t, tCachet, parseLang, localeFor } from "@/lib/i18n/partage";

const DEFAULT_FIELDS: DocumentField[] = ["fonction", "telephone", "email", "ville"];

export default async function PartageFichesPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ date?: string; fields?: string | string[]; lang?: string; apercu?: string; telecharger?: string }>;
}) {
  const { token } = await params;
  const { date: queryDate, fields, lang: langRaw, apercu: apercuRaw, telecharger } = await searchParams;
  const apercu = apercuRaw === "1";
  const lang = parseLang(langRaw);
  const share = await resolveDocumentsShareToken(token);
  const date = share?.dateLock ?? queryDate;

  if (!share || !date) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-semibold">{t(lang, "lien_introuvable")}</h1>
        <p className="text-text-muted">{t(lang, "lien_invalide")}</p>
      </div>
    );
  }

  const { projet, showContacts, options } = share;

  const selectedFields = fields === undefined ? new Set(DEFAULT_FIELDS) : parseFields(fields);
  // Réglages du lien : ce que l'équipe a retiré n'est ni affiché, ni proposé dans les cases.
  const retires: DocumentField[] = ["sexe", ...(showContacts ? [] : (["telephone", "email"] as DocumentField[])), ...(options.age ? [] : (["age"] as DocumentField[])), ...(options.ville ? [] : (["ville"] as DocumentField[]))];
  for (const champ of retires) selectedFields.delete(champ);

  // Même ordre que le trombi : silhouettes et doublures d'abord, puis les figurant·es par fonction.
  const bookings = rangerParCachetEtFonction(await getConfirmedBookings(projet.id, date), (b) => ({
    cachet: b.cachet,
    fonction: b.fonction,
    nom: b.figurant.nom,
    prenom: b.figurant.prenom,
  }));
  const figurantIds = bookings.map((b) => b.figurant.id);
  const today = new Date().toISOString().slice(0, 10);
  const [photosByFigurant, futureBookingsByFigurant, commentairesParProfil] = await Promise.all([
    getPhotosDocumentsProjet(projet.id, figurantIds),
    // Lien public : seulement les autres dates de CE projet. Les bookings de la personne sur d'autres projets
    // (d'autres équipes, parfois confidentiels) ne sortent jamais sur un lien de partage.
    options.autresDates ? getProjetBookingDatesByFigurant(projet.id, figurantIds) : Promise.resolve(new Map<string, FutureBooking[]>()),
    options.commentairesProfil ? commentairesProfilsDuLien(token) : Promise.resolve({} as Record<string, CommentaireProfilDoc[]>),
  ]);
  const documentTemplate = await getDocumentTemplate(createAdminClient(), projet.id);

  return (
    <div className="flex flex-col gap-4">
      <OngletsDocuments token={token} share={share} date={date} actif="fiches" lang={lang} apercu={apercu} />

      <div className="print-hide flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t(lang, "fiches_mensuration")}</h1>
        <div className="flex flex-wrap items-center gap-3">
          <LangToggle lang={lang} basePath={`/partage/documents/${token}/fiches`} otherParams={{ date, apercu: apercu ? "1" : undefined }} />
          <DownloadPdfButton filename={`fiches-mensuration-${date}.pdf`} orientation="landscape" lang={lang} auto={telecharger === "1"} />
          <PrintButton lang={lang} />
        </div>
      </div>

      <FieldsToggle
        projetId={projet.id}
        date={date}
        selected={selectedFields}
        excludeFields={retires}
        extraHidden={{ apercu: apercu ? "1" : undefined }}
        lang={lang}
      />

      {bookings.length === 0 && (
        <PrintSheet orientation="landscape">
          <p className="py-6 text-center text-gray-500">{t(lang, "aucun_booking_confirme")}</p>
        </PrintSheet>
      )}

      {bookings.map((b) => {
        const f = b.figurant;
        const photos = pickFichePhotos(photosByFigurant.get(f.id), projet.id);
        const age = computeAge(f.date_naissance);
        const coordonnees = [
          selectedFields.has("telephone") ? f.telephone : null,
          selectedFields.has("email") ? f.email : null,
          selectedFields.has("ville") ? f.ville : null,
          selectedFields.has("age") && age !== null ? `${age} ${t(lang, "ans")}` : null,
        ].filter(Boolean);

        return (
          <Fragment key={b.id}>
          <PrintSheet orientation="landscape">
            <div className="break-after-page">
              <DocumentLetterhead
                societe={projet.societe_production}
                filmNom={projetNomPublic(projet)}
                dateLabel={formatDateLong(date, localeFor(lang))}
                realisateur={projet.realisateur}
                logoUrl={documentTemplate.logoUrl}
                accentColor={documentTemplate.accentColor}
                lang={lang}
              />
              <MensurationSheet
                figurant={f}
                photos={photos}
                lang={lang}
                header={
                  <>
                    <p className="mt-0.5 text-sm text-gray-600">
                      {formatDateShort(date)}
                      {selectedFields.has("fonction") && b.fonction ? ` · ${b.fonction}` : ""}
                    </p>
                    {coordonnees.length > 0 && (
                      <p className="text-sm text-gray-600">{coordonnees.join(" · ")}</p>
                    )}
                  </>
                }
                extraRows={[
                  [t(lang, "cachet"), tCachet(lang, b.cachet) ?? "—"],
                  [t(lang, "convocation"), b.heure_convocation ? formatHeureConvocation(b.heure_convocation) : "—"],
                ]}
                futureBookings={(futureBookingsByFigurant.get(f.id) ?? []).filter((fb) => fb.id !== b.id && fb.date >= today)}
              />
            </div>
          </PrintSheet>
          {/* Sous la fiche, jamais imprimé : le fil de commentaires de ce profil (réglage du lien). */}
          {options.commentairesProfil && (
            <CommentairesProfilPartage token={token} figurantId={f.id} initial={commentairesParProfil[f.id] ?? []} lang={lang} />
          )}
          </Fragment>
        );
      })}
    </div>
  );
}
