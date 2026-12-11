import { Fragment } from "react";
import { nomComplet } from "@/lib/noms";
import Image from "@/components/ui/image";
import { createAdminClient } from "@/lib/supabase/admin";
import { Card, Badge } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { getDocOptions } from "@/lib/partage/data";
import {
  getPhotosByFigurantId,
  pickPortrait,
  getCachetFonctionByFigurant,
  getProjetBookingDatesByFigurant,
  type FutureBooking,
} from "@/lib/documents/data";
import { buildSlotItems, type PartageEssayageRow } from "@/lib/essayages/partage-planning";
import { formatDateShort } from "@/lib/format-date";
import { getEssayageLieuProjet } from "@/lib/essayages/lieu";
import { sortiesDuProjet } from "@/lib/bookings/sorties";
import { visibleCostumeProjet } from "@/lib/bookings/sorties-regles";
import { t, tCachet, tStatut, type Lang } from "@/lib/i18n/partage";

const COLUMN_COUNT = 9;

// Planning des essayages d'un lien, jour par jour. Même contenu sur la page du lien Essayages et dans l'onglet
// « Essayages » du lien costume.
// `confirmesSeulement` (lien costume) : seulement les personnes confirmées sur le projet, et celles qui l'ont été puis
// ne tournent plus ; jamais quelqu'un en PER ou proposé.
export async function ContenuEssayages({
  token,
  projet,
  lang,
  confirmesSeulement = false,
}: {
  token: string;
  projet: { id: string };
  lang: Lang;
  confirmesSeulement?: boolean;
}) {
  const supabase = createAdminClient();
  const { data: essayagesRaw } = await supabase
    .from("essayages")
    .select("id, date, heure, lieu, statut, notes, numero_costume, creneau_id, figurants(id, prenom, nom)")
    .eq("projet_id", projet.id)
    // Le lien de partage ne montre que ce qui est acté — les propositions pas
    // encore confirmées restent internes.
    .in("statut", ["confirmé", "fait"])
    .order("date", { ascending: true, nullsFirst: false })
    .returns<PartageEssayageRow[]>();

  // Réglages du lien : les notes et les dates de tournage que l'équipe a retirées ne quittent pas le serveur.
  // Qui n'a plus aucune journée sur le projet (annulé·e, désisté·e, retiré·e) : à ne plus contacter.
  const [options, sorties] = await Promise.all([getDocOptions({ token, type: "essayages" }), sortiesDuProjet(projet.id)]);
  const essayages = (essayagesRaw ?? [])
    .filter((e) => !confirmesSeulement || !e.figurants || visibleCostumeProjet(sorties, e.figurants.id))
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

  const byDate = new Map<string, PartageEssayageRow[]>();
  for (const e of essayages) {
    const key = e.date ?? "Date à confirmer";
    const list = byDate.get(key) ?? [];
    list.push(e);
    byDate.set(key, list);
  }

  const groups = Array.from(byDate.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, dateRows]) => [date, buildSlotItems(dateRows, creneauById)] as const);

  return (
    <div className="flex flex-col gap-4">
        {groups.map(([date, items]) => (
          <Card key={date} className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-text-muted">
                {date === "Date à confirmer" ? t(lang, "date_a_confirmer") : formatDateShort(date)}
              </h2>
              {date !== "Date à confirmer" && (
                <div className="flex flex-wrap gap-2">
                  <ButtonLink href={`/partage/essayages/${token}/planning?date=${date}&lang=${lang}`} variant="secondary">
                    {t(lang, "telecharger_planning")}
                  </ButtonLink>
                  <ButtonLink href={`/partage/essayages/${token}/fiches?date=${date}&lang=${lang}`} variant="secondary">
                    {t(lang, "telecharger_fiches")}
                  </ButtonLink>
                </div>
              )}
            </div>
            {/* Une fiche par essayage sur téléphone ; les mêmes données restent dans le tableau desktop. */}
            <div className="grid gap-3 md:hidden" aria-label={t(lang, "planning_essayages_jour")}>
              {items.map(({ row: e, slotLabel: label, showSlotHeader, slotNumber, sansHeure }) => {
                const portrait = e.figurants ? pickPortrait(photosByFigurant.get(e.figurants.id), projet.id) : null;
                const cf = e.figurants ? cachetFonctionByFigurant.get(e.figurants.id) : null;
                const tournageDates = e.figurants ? bookingDatesByFigurant.get(e.figurants.id) ?? [] : [];
                return (
                  <Fragment key={e.id}>
                    {showSlotHeader && (
                      <h3 className="pt-2 text-xs font-semibold uppercase tracking-wide text-coral">
                        {sansHeure ? t(lang, "heure_non_renseignee") : `${t(lang, "creneau")} ${slotNumber} : ${label}`}
                      </h3>
                    )}
                    <article className="min-w-0 rounded-xl border border-border bg-ink-raised-2 p-3">
                      <div className="flex items-start gap-3">
                        <div className="relative h-16 w-12 shrink-0 overflow-hidden rounded-lg bg-ink-raised">
                          {portrait?.url && <Image src={portrait.url} alt="" fill className="object-cover" />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className={e.figurants && sorties.duProjet.has(e.figurants.id) ? "break-words font-semibold line-through decoration-2" : "break-words font-semibold"}>
                            {e.figurants ? nomComplet(e.figurants) : "—"}
                          </p>
                          {e.figurants && sorties.duProjet.has(e.figurants.id) && (
                            <p className="mt-1 text-xs font-bold text-text">
                              ⛔ {t(lang, "ne_tourne_plus")} ({t(lang, `sortie_${sorties.duProjet.get(e.figurants.id)!}`)})
                            </p>
                          )}
                          <div className="mt-1 flex flex-wrap gap-2">
                            <Badge tone={e.statut === "fait" ? "turquoise" : "coral"}>
                              {tStatut(lang, e.statut)}
                            </Badge>
                            {e.numero_costume && <Badge tone="coral">{e.numero_costume}</Badge>}
                          </div>
                        </div>
                      </div>
                      <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-2 text-sm">
                        <dt className="text-text-muted">{t(lang, "col_fonction")}</dt>
                        <dd className="min-w-0 break-words">{cf?.fonction ?? "—"}</dd>
                        <dt className="text-text-muted">{t(lang, "col_cachet")}</dt>
                        <dd className="min-w-0 break-words">{tCachet(lang, cf?.cachet ?? null) ?? "—"}</dd>
                        <dt className="text-text-muted">{t(lang, "col_dates_tournage")}</dt>
                        <dd className="min-w-0 break-words">
                          {tournageDates.length > 0 ? tournageDates.map((b) => formatDateShort(b.date)).join(", ") : "—"}
                        </dd>
                        <dt className="text-text-muted">{t(lang, "col_lieu")}</dt>
                        <dd className="min-w-0 break-words">{e.lieu ?? lieuProjet.nom ?? "—"}</dd>
                        <dt className="text-text-muted">{t(lang, "col_notes")}</dt>
                        <dd className="min-w-0 break-words whitespace-pre-wrap">{e.notes ?? "—"}</dd>
                      </dl>
                    </article>
                  </Fragment>
                );
              })}
            </div>
            <div className="hidden max-w-full overflow-x-auto md:block">
              <table className="w-full min-w-[980px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-text-muted">
                  <th className="py-2 pr-4 font-medium">{t(lang, "col_photo")}</th>
                  <th className="py-2 pr-4 font-medium">{t(lang, "col_figurant")}</th>
                  <th className="py-2 pr-4 font-medium">{t(lang, "col_fonction")}</th>
                  <th className="py-2 pr-4 font-medium">{t(lang, "col_cachet")}</th>
                  <th className="py-2 pr-4 font-medium">{t(lang, "col_costume")}</th>
                  <th className="py-2 pr-4 font-medium">{t(lang, "col_dates_tournage")}</th>
                  <th className="py-2 pr-4 font-medium">{t(lang, "col_lieu")}</th>
                  <th className="py-2 pr-4 font-medium">{t(lang, "col_statut")}</th>
                  <th className="py-2 pr-4 font-medium">{t(lang, "col_notes")}</th>
                </tr>
              </thead>
              <tbody>
                {items.map(({ row: e, slotLabel: label, showSlotHeader, slotNumber, sansHeure }) => {
                  const portrait = e.figurants ? pickPortrait(photosByFigurant.get(e.figurants.id), projet.id) : null;
                  const cf = e.figurants ? cachetFonctionByFigurant.get(e.figurants.id) : null;
                  const fonction = cf?.fonction;
                  const cachet = cf?.cachet;
                  const tournageDates = e.figurants ? bookingDatesByFigurant.get(e.figurants.id) ?? [] : [];
                  return (
                    <Fragment key={e.id}>
                      {showSlotHeader && (
                        <tr>
                          <td colSpan={COLUMN_COUNT} className="pb-1 pt-3 text-xs font-semibold uppercase tracking-wide text-coral first:pt-0">
                            {sansHeure ? t(lang, "heure_non_renseignee") : `${t(lang, "creneau")} ${slotNumber} : ${label}`}
                          </td>
                        </tr>
                      )}
                      <tr className="border-b border-border last:border-0">
                        <td className="py-2 pr-4">
                          <div className="relative h-12 w-9 overflow-hidden rounded bg-ink-raised-2">
                            {portrait?.url && (
                              <Image src={portrait.url} alt="" fill className="object-cover" />
                            )}
                          </div>
                        </td>
                        <td className="py-2 pr-4 font-medium">
                          <span className={e.figurants && sorties.duProjet.has(e.figurants.id) ? "line-through decoration-2" : undefined}>
                            {e.figurants ? nomComplet(e.figurants) : "—"}
                          </span>
                          {e.figurants && sorties.duProjet.has(e.figurants.id) && (
                            <span className="mt-0.5 block text-xs font-bold text-text">
                              ⛔ {t(lang, "ne_tourne_plus")} ({t(lang, `sortie_${sorties.duProjet.get(e.figurants.id)!}`)})
                            </span>
                          )}
                        </td>
                        <td className="py-2 pr-4 text-text-muted">{fonction ?? "—"}</td>
                        <td className="py-2 pr-4 text-text-muted">{tCachet(lang, cachet ?? null) ?? "—"}</td>
                        <td className="py-2 pr-4">
                          {e.numero_costume ? <Badge tone="coral">{e.numero_costume}</Badge> : <span className="text-text-muted">—</span>}
                        </td>
                        <td className="py-2 pr-4 text-text-muted">
                          {tournageDates.length > 0
                            ? tournageDates.map((b) => formatDateShort(b.date)).join(", ")
                            : "—"}
                        </td>
                        <td className="py-2 pr-4 text-text-muted">{e.lieu ?? lieuProjet.nom ?? "—"}</td>
                        <td className="py-2 pr-4">
                          <Badge tone={e.statut === "fait" ? "turquoise" : e.statut === "confirmé" ? "coral" : "yellow"}>
                            {tStatut(lang, e.statut)}
                          </Badge>
                        </td>
                        <td className="py-2 pr-4 text-text-muted">{e.notes ?? "—"}</td>
                      </tr>
                    </Fragment>
                  );
                })}
              </tbody>
              </table>
            </div>
          </Card>
        ))}
        {groups.length === 0 && <p className="text-sm text-text-muted">{t(lang, "aucun_essayage")}</p>}
    </div>
  );
}
