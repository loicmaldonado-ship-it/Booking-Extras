import { nomComplet } from "@/lib/noms";
import { Fragment } from "react";
import { getPhotosDocumentsProjet } from "@/lib/documents/photos-projet";
import Image from "@/components/ui/image";
import { getConfirmedBookings, pickPortrait, type ConfirmedBooking } from "@/lib/documents/data";
import { getDocumentTemplate } from "@/lib/documents/templates";
import { createAdminClient } from "@/lib/supabase/admin";
import { PrintSheet } from "@/components/documents/print-sheet";
import { EnTeteGroupeTrombi, CLASSE_GRILLE_TROMBI, CLASSE_PHOTO_TROMBI } from "@/components/documents/trombi-style";
import { PrintButton } from "@/components/documents/print-button";
import { DownloadPdfButton } from "@/components/documents/download-pdf-button";
import { FieldsToggle } from "@/components/documents/fields-toggle";
import { DocumentLetterhead } from "@/components/documents/letterhead";
import { computeAge, parseFields, formatHeureConvocation, type DocumentField } from "@/lib/documents/fields";
import { formatDateLong } from "@/lib/format-date";
import { resolveDocumentsShareToken } from "@/lib/partage/data";
import { OngletsDocuments } from "@/components/partage/onglets-documents";
import { cleGroupe, familleATitrer, familleCachet, LIBELLE_FAMILLE, parFamille, parseFamille, rangerParCachetEtFonction, type FamilleCachet } from "@/lib/documents/ordre";
import { FiltreFamille } from "@/components/partage/filtre-famille";
import { projetNomPublic } from "@/lib/projets/types";
import { LangToggle } from "@/components/partage/lang-toggle";
import { t, tCachet, parseLang, localeFor, type Lang } from "@/lib/i18n/partage";
import { feuillesTrombi, remplirFeuilles, suitesDeGroupe, LARGEUR_COLONNE_TROMBI } from "@/components/documents/trombi-feuille";

type FlatItem = {
  booking: ConfirmedBooking;
  famille: FamilleCachet;
  groupe: string;
  cachetLabel: string;
  fonctionLabel: string;
  heuresLabel: string;
};

// Toujours rangé par cachet puis par fonction : silhouettes et doublures d'abord, puis les figurant·es groupé·es par
// fonction (tous les passants, puis tous les clients de bar…). L'heure de convocation est rappelée dans l'intertitre.
function rangerPourTrombi(bookings: ConfirmedBooking[], lang: Lang): FlatItem[] {
  const ranges = rangerParCachetEtFonction(bookings, (b) => ({ cachet: b.cachet, fonction: b.fonction, nom: b.figurant.nom, prenom: b.figurant.prenom }));
  const heures = new Map<string, Set<string>>();
  for (const b of ranges) {
    const cle = cleGroupe(b);
    if (b.heure_convocation) (heures.get(cle) ?? heures.set(cle, new Set()).get(cle)!).add(b.heure_convocation);
  }
  return ranges.map((b) => {
    const cle = cleGroupe(b);
    return {
      booking: b,
      famille: familleCachet(b.cachet),
      groupe: cle,
      cachetLabel: b.cachet ? tCachet(lang, b.cachet) ?? b.cachet : t(lang, "cachet_non_assigne"),
      fonctionLabel: b.fonction?.trim() || t(lang, "sans_fonction_assignee"),
      heuresLabel: Array.from(heures.get(cle) ?? []).sort().map(formatHeureConvocation).join(" / "),
    };
  });
}

export default async function PartageTrombisPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ date?: string; fields?: string | string[]; lang?: string; apercu?: string; telecharger?: string; famille?: string | string[] }>;
}) {
  const { token } = await params;
  const { date: queryDate, fields, lang: langRaw, apercu: apercuRaw, telecharger, famille: familleRaw } = await searchParams;
  // Une seule catégorie demandée (silhouettes, doublures, figurant·es) : à l'écran et dans le PDF.
  const famille = parseFamille(familleRaw);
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

  // Les trombis n'affichent téléphone/email que si le lien a été généré
  // "avec les contacts" (showContacts) — décision explicite prise au moment
  // du partage, la même que pour la fiche mensu.
  const selectedFields = parseFields(fields);
  if (!showContacts) {
    selectedFields.delete("telephone");
    selectedFields.delete("email");
  }
  // Réglages du lien : ce que l'équipe a retiré n'est ni affiché, ni proposé dans les cases.
  const retires: DocumentField[] = ["sexe", ...(showContacts ? [] : (["telephone", "email"] as DocumentField[])), ...(options.age ? [] : (["age"] as DocumentField[])), ...(options.ville ? [] : (["ville"] as DocumentField[]))];
  for (const champ of retires) selectedFields.delete(champ);
  const showFonction = selectedFields.has("fonction");

  const tous = await getConfirmedBookings(projet.id, date);
  const bookings = famille ? tous.filter((b) => familleCachet(b.cachet) === famille) : tous;
  const photosByFigurant = await getPhotosDocumentsProjet(projet.id, bookings.map((b) => b.figurant.id));
  // Chaque catégorie commence sur sa propre page, et son nom est rappelé dans l'en-tête de chacune de ses pages :
  // silhouettes, doublures et figurant·es ne se mélangent jamais sur une feuille.
  const items = rangerPourTrombi(bookings, lang);
  // Nombre de personnes de chaque groupe, écrit à côté de son titre (30/12/2026, comme sur le trombi de Bookings).
  const tailleGroupe = new Map<string, number>();
  for (const i of items) tailleGroupe.set(i.groupe, (tailleGroupe.get(i.groupe) ?? 0) + 1);
  const parCategorie = parFamille(items, (i) => i.booking.cachet);
  const titrer = familleATitrer(parCategorie);
  const decouper = (lignes: number) =>
    parCategorie.flatMap((g) =>
      remplirFeuilles(g.membres, (i) => i.groupe, lignes).map((page) => ({
        page,
        rappel: titrer ? `${LIBELLE_FAMILLE[g.famille][lang]} (${g.membres.length})` : "",
      }))
    );
  // Même format pour toutes les feuilles du lien ; 12 px de réserve par carte : ici un nom long passe sur deux lignes.
  const { format } = feuillesTrombi((lignes) => decouper(lignes).map((p) => p.page), (i) => i.groupe, {
    champs: selectedFields.size,
    supplement: 12,
  });
  const pages = decouper(format.lignes);
  // Une catégorie commence toujours sur sa propre feuille ; à l'intérieur, un groupe peut continuer sur la suivante.
  const suites = suitesDeGroupe(pages.map((p) => p.page), (i) => i.groupe);
  const documentTemplate = await getDocumentTemplate(createAdminClient(), projet.id);

  return (
    <div className="flex flex-col gap-4">
      <OngletsDocuments token={token} share={share} date={date} actif="trombis" lang={lang} apercu={apercu} famille={famille} />

      <div className="print-hide flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t(lang, "trombis")}</h1>
        <div className="flex flex-wrap items-center gap-3">
          <LangToggle lang={lang} basePath={`/partage/documents/${token}/trombis`} otherParams={{ date, apercu: apercu ? "1" : undefined, famille: famille ?? undefined }} />
          <DownloadPdfButton filename={`trombis-${date}${famille ? `-${famille}` : ""}.pdf`} orientation="landscape" lang={lang} auto={telecharger === "1"} />
          <PrintButton lang={lang} />
        </div>
      </div>

      <FieldsToggle
        projetId={projet.id}
        date={date}
        selected={selectedFields}
        excludeFields={retires}
        extraHidden={{ apercu: apercu ? "1" : undefined, famille: famille ?? undefined }}
        lang={lang}
      />

      <FiltreFamille token={token} doc="trombis" date={date} cachets={tous.map((b) => b.cachet)} actif={famille} lang={lang} apercu={apercu} />

      {pages.length === 0 && (
        <PrintSheet orientation="landscape">
          <DocumentLetterhead
            societe={projet.societe_production}
            filmNom={projetNomPublic(projet)}
            dateLabel={formatDateLong(date, localeFor(lang))}
            realisateur={projet.realisateur}
            logoUrl={documentTemplate.logoUrl}
            accentColor={documentTemplate.accentColor}
            lang={lang}
          />
          <p className="py-6 text-center text-gray-500">{t(lang, famille && tous.length > 0 ? "personne_categorie" : "aucun_booking_confirme")}</p>
        </PrintSheet>
      )}

      {pages.map(({ page, rappel }, pageIndex) => {
        let dernierGroupe: string | null = null;

        return (
          <PrintSheet
            key={pageIndex}
            orientation="landscape"
            fixedHeight
            className="break-after-page print:break-after-page"
            pageLabel={pages.length > 1 ? `${pageIndex + 1} / ${pages.length}` : undefined}
          >
            <DocumentLetterhead
              societe={projet.societe_production}
              filmNom={projetNomPublic(projet)}
              dateLabel={
                <>
                  {formatDateLong(date, localeFor(lang))}
                  {rappel && (
                    <>
                      {" · "}
                      <strong className="font-bold uppercase text-black">{rappel}</strong>
                    </>
                  )}
                </>
              }
              realisateur={projet.realisateur}
            logoUrl={documentTemplate.logoUrl}
            accentColor={documentTemplate.accentColor}
            lang={lang}
            />

            <div className={CLASSE_GRILLE_TROMBI}>
              {page.map((item) => {
                const showHeader = item.groupe !== dernierGroupe;
                dernierGroupe = item.groupe;
                const portrait = pickPortrait(photosByFigurant.get(item.booking.figurant.id), projet.id);
                const age = computeAge(item.booking.figurant.date_naissance);

                return (
                  <Fragment key={item.booking.id}>
                    {showHeader && (
                      <EnTeteGroupeTrombi>
                        {item.cachetLabel} · {item.fonctionLabel}
                        {` (${tailleGroupe.get(item.groupe) ?? 0})`}
                        {item.heuresLabel ? ` — ${item.heuresLabel}` : ""}
                        {suites[pageIndex] && item === page[0] ? ` (${t(lang, "suite")})` : ""}
                      </EnTeteGroupeTrombi>
                    )}
                    <div className="flex flex-col items-center gap-0.5 text-center" style={{ width: LARGEUR_COLONNE_TROMBI, marginBottom: format.ecart }}>
                      <div className={`relative ${CLASSE_PHOTO_TROMBI}`} style={{ width: format.largeurPhoto, height: format.hauteurPhoto }}>
                        {portrait?.url && (
                          <Image src={portrait.url} alt="" fill className="object-cover" />
                        )}
                      </div>
                      <span className="text-[10px] font-medium leading-tight">
                        {nomComplet(item.booking.figurant)}
                      </span>
                      {showFonction && item.booking.fonction && (
                        <span className="text-[8px] italic leading-tight text-gray-500">
                          {item.booking.fonction}
                        </span>
                      )}
                      <div className="flex flex-col text-[8px] leading-tight text-gray-600">
                        {selectedFields.has("age") && age !== null && (
                          <span>
                            {age} {t(lang, "ans")}
                          </span>
                        )}
                        {selectedFields.has("ville") && item.booking.figurant.ville && (
                          <span>{item.booking.figurant.ville}</span>
                        )}
                        {selectedFields.has("telephone") && item.booking.figurant.telephone && (
                          <span>{item.booking.figurant.telephone}</span>
                        )}
                        {selectedFields.has("email") && item.booking.figurant.email && (
                          <span className="max-w-[128px] truncate">{item.booking.figurant.email}</span>
                        )}
                      </div>
                    </div>
                  </Fragment>
                );
              })}
            </div>
          </PrintSheet>
        );
      })}
    </div>
  );
}
