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
import { adresseDocument, resolveDocumentsShareToken } from "@/lib/partage/data";
import { OngletsDocuments } from "@/components/partage/onglets-documents";
import { familleATitrer, familleCachet, LIBELLE_FAMILLE, parFamille, parseFamille, rangerParCachetEtFonction } from "@/lib/documents/ordre";
import { FiltreFamille } from "@/components/partage/filtre-famille";
import Link from "@/components/ui/lien";
import { nomComplet } from "@/lib/noms";
import { commentairesProfilsDuLien, type CommentaireProfilDoc } from "@/lib/partage/suivi";
import { CommentairesProfilPartage } from "@/components/partage/commentaires-profil-partage";
import { projetNomPublic } from "@/lib/projets/types";
import { LangToggle } from "@/components/partage/lang-toggle";
import { t, tCachet, parseLang, localeFor } from "@/lib/i18n/partage";

const DEFAULT_FIELDS: DocumentField[] = ["fonction", "telephone", "email", "ville"];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Nom de fichier : sans accent ni espace.
const pourFichier = (texte: string) =>
  texte
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
const BOUTON = "rounded-full border-2 border-border-strong bg-ink px-4 py-2 text-sm font-semibold text-text transition-colors hover:border-text";

export default async function PartageFichesPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{
    date?: string;
    fields?: string | string[];
    lang?: string;
    apercu?: string;
    telecharger?: string;
    famille?: string | string[];
    profil?: string | string[];
  }>;
}) {
  const { token } = await params;
  const { date: queryDate, fields, lang: langRaw, apercu: apercuRaw, telecharger, famille: familleRaw, profil: profilRaw } = await searchParams;
  // 14/12/2026, Loïc : une seule catégorie (silhouettes, doublures, figurant·es), ou « télécharger qu'une fiche mensu
  // pour une personne ». Toujours un tri de la même liste : les personnes confirmées de cette journée, rien d'autre.
  const famille = parseFamille(familleRaw);
  const profil = typeof profilRaw === "string" && UUID.test(profilRaw) ? profilRaw : null;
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
  const tous = rangerParCachetEtFonction(await getConfirmedBookings(projet.id, date), (b) => ({
    cachet: b.cachet,
    fonction: b.fonction,
    nom: b.figurant.nom,
    prenom: b.figurant.prenom,
  }));
  const bookings = profil ? tous.filter((b) => b.figurant.id === profil) : famille ? tous.filter((b) => familleCachet(b.cachet) === famille) : tous;
  const seule = profil ? bookings[0] ?? null : null;
  // À l'écran, un intertitre quand on change de catégorie (jamais imprimé : chaque fiche porte déjà son cachet).
  const categories = parFamille(bookings, (b) => b.cachet);
  const titrer = !profil && familleATitrer(categories);
  const premierDe = new Map(categories.map((c) => [c.membres[0].id, c]));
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
      <OngletsDocuments token={token} share={share} date={date} actif="fiches" lang={lang} apercu={apercu} famille={famille} />

      <div className="print-hide flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{seule ? t(lang, "fiche_de", { nom: nomComplet(seule.figurant) }) : t(lang, "fiches_mensuration")}</h1>
        <div className="flex flex-wrap items-center gap-3">
          <LangToggle lang={lang} basePath={`/partage/documents/${token}/fiches`} otherParams={{ date, apercu: apercu ? "1" : undefined, famille: famille ?? undefined, profil: profil ?? undefined }} />
          <DownloadPdfButton
            filename={
              seule
                ? `fiche-mensuration-${pourFichier(nomComplet(seule.figurant))}-${date}.pdf`
                : `fiches-mensuration-${date}${famille ? `-${famille}` : ""}.pdf`
            } orientation="landscape" lang={lang} auto={telecharger === "1"} />
          <PrintButton lang={lang} />
        </div>
      </div>

      <FieldsToggle
        projetId={projet.id}
        date={date}
        selected={selectedFields}
        excludeFields={retires}
        extraHidden={{ apercu: apercu ? "1" : undefined, famille: famille ?? undefined, profil: profil ?? undefined }}
        lang={lang}
      />

      {profil ? (
        <div className="print-hide">
          <Link href={adresseDocument(token, "fiches", date, lang, apercu)} className={BOUTON}>
            {t(lang, "toutes_les_fiches")}
          </Link>
        </div>
      ) : (
        <FiltreFamille token={token} doc="fiches" date={date} cachets={tous.map((b) => b.cachet)} actif={famille} lang={lang} apercu={apercu} />
      )}

      {bookings.length === 0 && (
        <PrintSheet orientation="landscape">
          <p className="py-6 text-center text-gray-500">{t(lang, famille && !profil && tous.length > 0 ? "personne_categorie" : "aucun_booking_confirme")}</p>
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
          {titrer && premierDe.has(b.id) && (
            <h2 className="print-hide mt-2 rounded-xl border-2 border-text bg-ink px-3 py-2 text-lg font-bold text-text" data-cadre="libre">
              {LIBELLE_FAMILLE[premierDe.get(b.id)!.famille][lang]} ({premierDe.get(b.id)!.membres.length})
            </h2>
          )}
          {/* Au-dessus de chaque fiche, jamais imprimé : son nom, et sa fiche seule en PDF. */}
          {!profil && (
            <div className="print-hide flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-text">{nomComplet(f)}</p>
              <Link href={adresseDocument(token, "fiches", date, lang, apercu, true, { profil: f.id })} className={BOUTON}>
                {t(lang, "telecharger_cette_fiche")}
              </Link>
            </div>
          )}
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
