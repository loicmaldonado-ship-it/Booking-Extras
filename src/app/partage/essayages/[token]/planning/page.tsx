import { nomComplet } from "@/lib/noms";
import { sortiesDuProjet } from "@/lib/bookings/sorties";
import { visibleCostumeProjet } from "@/lib/bookings/sorties-regles";
import { Fragment } from "react";
import Image from "@/components/ui/image";
import { createAdminClient } from "@/lib/supabase/admin";
import { resolvePartageToken, getDocOptions, accueilLien } from "@/lib/partage/data";
import {
  getPhotosByFigurantId,
  pickPortrait,
  getCachetFonctionByFigurant,
  getProjetBookingDatesByFigurant,
  type FutureBooking,
} from "@/lib/documents/data";
import { buildSlotItems, type PartageEssayageRow } from "@/lib/essayages/partage-planning";
import { PrintSheet } from "@/components/documents/print-sheet";
import { PrintButton } from "@/components/documents/print-button";
import { DownloadPdfButton } from "@/components/documents/download-pdf-button";
import { DocumentLetterhead } from "@/components/documents/letterhead";
import { getDocumentTemplate } from "@/lib/documents/templates";
import { formatDateShort, formatDateLong } from "@/lib/format-date";
import { projetNomPublic } from "@/lib/projets/types";
import { getEssayageLieuProjet } from "@/lib/essayages/lieu";
import { LangToggle } from "@/components/partage/lang-toggle";
import { t, tCachet, tStatut, parseLang, localeFor } from "@/lib/i18n/partage";

import { ButtonLink } from "@/components/ui/button";
const COLUMN_COUNT = 9;

export default async function PartageEssayagesPlanningPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ date?: string; lang?: string }>;
}) {
  const { token } = await params;
  const { date, lang: langRaw } = await searchParams;
  const lang = parseLang(langRaw);
  const projet = await resolvePartageToken(token, "essayages");

  if (!projet) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-semibold">{t(lang, "lien_introuvable")}</h1>
        <p className="text-text-muted">{t(lang, "lien_invalide")}</p>
      </div>
    );
  }

  if (!date) {
    return <p className="text-text-muted">{t(lang, "choisir_journee")}</p>;
  }

  const supabase = createAdminClient();
  const { data: essayagesRaw } = await supabase
    .from("essayages")
    .select("id, date, heure, lieu, statut, notes, numero_costume, creneau_id, figurants(id, prenom, nom)")
    .eq("projet_id", projet.id)
    .eq("date", date)
    .in("statut", ["confirmé", "fait"])
    .returns<PartageEssayageRow[]>();

  // Réglages du lien : les notes et les dates de tournage que l'équipe a retirées ne quittent pas le serveur.
  const options = await getDocOptions({ token, type: "essayages" });
  // Lien costume : seulement les personnes confirmées sur le projet (jamais quelqu'un en PER ou proposé).
  const sorties = projet.lienCostume ? await sortiesDuProjet(projet.id) : null;
  const essayages = (essayagesRaw ?? [])
    .filter((e) => !sorties || !e.figurants || visibleCostumeProjet(sorties, e.figurants.id))
    .map((e) => (options.notes ? e : { ...e, notes: null }));

  const creneauIds = essayages.map((e) => e.creneau_id).filter((id): id is string => !!id);
  const figurantIds = essayages.map((e) => e.figurants?.id).filter((id): id is string => !!id);
  const [{ data: creneauxRaw }, photosByFigurant, cachetFonctionByFigurant, bookingDatesByFigurant, lieuProjet] = await Promise.all([
    creneauIds.length > 0
      ? supabase.from("essayage_creneaux").select("id, heure_debut, heure_fin").in("id", creneauIds)
      : Promise.resolve({ data: [] as { id: string; heure_debut: string; heure_fin: string }[] }),
    getPhotosByFigurantId(figurantIds),
    getCachetFonctionByFigurant(projet.id, figurantIds),
    options.autresDates ? getProjetBookingDatesByFigurant(projet.id, figurantIds) : Promise.resolve(new Map<string, FutureBooking[]>()),
    getEssayageLieuProjet(projet.id),
  ]);
  const creneauById = new Map((creneauxRaw ?? []).map((c) => [c.id, c]));

  const items = buildSlotItems(essayages, creneauById);
  const documentTemplate = await getDocumentTemplate(supabase, projet.id);

  return (
    <div className="flex flex-col gap-4">
      <ButtonLink variant="ghost" taille="petit" className="print-hide self-start"
        href={accueilLien(token, "essayages", projet.lienCostume, lang)}
      >
        {t(lang, "retour_planning")}
      </ButtonLink>

      <div className="print-hide flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">
          {t(lang, "planning_essayage_titre")} — {projetNomPublic(projet)} — {formatDateShort(date)}
        </h1>
        <div className="flex flex-wrap items-center gap-3">
          <LangToggle lang={lang} basePath={`/partage/essayages/${token}/planning`} otherParams={{ date }} />
          <DownloadPdfButton filename={`planning-essayage-${projetNomPublic(projet)}-${date}.pdf`} orientation="landscape" lang={lang} />
          <PrintButton lang={lang} />
        </div>
      </div>

      <p className="print-hide text-sm text-text-muted md:hidden">
        {lang === "en" ? "This preview is scaled down. Download the PDF or print it for a readable document." : "Cet aperçu est réduit. Télécharge le PDF ou imprime-le pour lire le document confortablement."}
      </p>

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

        {items.length === 0 ? (
          <p className="py-6 text-center text-gray-500">{t(lang, "aucun_essayage_confirme_journee")}</p>
        ) : (
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b-2 border-black text-left">
                <th className="py-2 pr-3">{t(lang, "col_photo")}</th>
                <th className="py-2 pr-3">{t(lang, "col_figurant")}</th>
                <th className="py-2 pr-3">{t(lang, "col_fonction")}</th>
                <th className="py-2 pr-3">{t(lang, "col_cachet")}</th>
                <th className="py-2 pr-3">{t(lang, "col_costume")}</th>
                <th className="py-2 pr-3">{t(lang, "col_dates_tournage")}</th>
                <th className="py-2 pr-3">{t(lang, "col_lieu")}</th>
                <th className="py-2 pr-3">{t(lang, "col_statut")}</th>
                <th className="py-2 pr-3">{t(lang, "col_notes")}</th>
              </tr>
            </thead>
            <tbody>
              {items.map(({ row: e, slotLabel: label, showSlotHeader, slotNumber, sansHeure }) => {
                const portrait = e.figurants ? pickPortrait(photosByFigurant.get(e.figurants.id), projet.id) : null;
                const cf = e.figurants ? cachetFonctionByFigurant.get(e.figurants.id) : null;
                const tournageDates = e.figurants ? bookingDatesByFigurant.get(e.figurants.id) ?? [] : [];
                return (
                  <Fragment key={e.id}>
                    {showSlotHeader && (
                      <tr>
                        <td colSpan={COLUMN_COUNT} className="pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wide text-gray-700 first:pt-1">
                          {sansHeure ? t(lang, "heure_non_renseignee") : `${t(lang, "creneau")} ${slotNumber} : ${label}`}
                        </td>
                      </tr>
                    )}
                    <tr className="border-b border-gray-300">
                      <td className="py-1.5 pr-3">
                        <div className="relative h-14 w-10 overflow-hidden rounded bg-gray-100">
                          {portrait?.url && <Image src={portrait.url} alt="" fill className="object-cover" />}
                        </div>
                      </td>
                      <td className="py-1.5 pr-3 font-medium">
                        {e.figurants ? nomComplet(e.figurants) : "—"}
                      </td>
                      <td className="py-1.5 pr-3">{cf?.fonction ?? "—"}</td>
                      <td className="py-1.5 pr-3">{tCachet(lang, cf?.cachet ?? null) ?? "—"}</td>
                      <td className="py-1.5 pr-3">{e.numero_costume ?? "—"}</td>
                      <td className="py-1.5 pr-3">
                        {tournageDates.length > 0 ? tournageDates.map((b) => formatDateShort(b.date)).join(", ") : "—"}
                      </td>
                      <td className="py-1.5 pr-3">{e.lieu ?? lieuProjet.nom ?? "—"}</td>
                      <td className="py-1.5 pr-3">{tStatut(lang, e.statut)}</td>
                      <td className="py-1.5 pr-3">{e.notes ?? "—"}</td>
                    </tr>
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        )}
      </PrintSheet>
    </div>
  );
}
