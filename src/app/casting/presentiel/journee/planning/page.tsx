import { Fragment } from "react";
import { nomComplet, trierParNom } from "@/lib/noms";
import Image from "@/components/ui/image";
import { createAdminClient } from "@/lib/supabase/admin";
import { PrintSheet } from "@/components/documents/print-sheet";
import { PrintButton } from "@/components/documents/print-button";
import { DownloadPdfButton } from "@/components/documents/download-pdf-button";
import { BandeauProjet } from "@/components/projets/bandeau-projet";
import { ButtonLink } from "@/components/ui/button";
import { getPhotosByFigurantId } from "@/lib/documents/data";
import { portraitPresentiel } from "@/lib/casting-presentiel/portrait";
import { formatDateLong } from "@/lib/format-date";
import { idsOrNone, requireProjetAccess } from "@/lib/auth/session";
import type { Creneau } from "@/components/essayages/creneaux-panel";
import { heureCourte, paginerPlanning, type BlocPlanning } from "@/lib/casting-presentiel/planning-pages";
import { indexDeLaPause, pauseDe } from "@/lib/casting-presentiel/pause";
import { EnTeteGroupeTrombi, CLASSE_NOM_TROMBI, CLASSE_PHOTO_TROMBI } from "@/components/documents/trombi-style";

export const dynamic = "force-dynamic";

type EntryRow = {
  id: string;
  creneau_id: string | null;
  figurant_id: string;
  role_id: string | null;
  notes: string | null;
  figurants: { prenom: string; nom: string; telephone: string | null } | null;
  casting_roles: { nom: string } | null;
};

// Mesures de la feuille « Liste » (A4 portrait : 1123 px de haut, 1059 px une fois les marges retirées).
// Une carte de profil fait 84 px, plus 8 px d'air avant la suivante ; 14 px séparent deux créneaux (6 de plus que
// l'air déjà compté). Première feuille : grand en-tête (jusqu'à 187 px avec un titre et un lieu sur deux lignes)
// → 9 personnes ; feuilles suivantes : en-tête d'une ligne → 10 personnes. Vérifié à l'écran : rien ne dépasse.
const HAUTEUR_CARTE = 84;
const ESPACE_CRENEAUX = 14;
const MESURES = { premiere: 846, suivantes: 990, ligne: HAUTEUR_CARTE + 8, vide: 52, entre: ESPACE_CRENEAUX - 8 };
const SANS_CRENEAU = "sans-creneau";
// La pause déjeuner prend la place d'un créneau vide sur le fil de la journée.
const PAUSE = "pause-dejeuner";
// Lignes pointillées de la zone Notes : une tous les 18 px, le texte déjà noté sur le site s'écrit dessus.
const LIGNES_NOTES = [0, 1, 2];

export default async function CastingPresentielPlanningPage({
  searchParams,
}: {
  searchParams: Promise<{ projet_id?: string; date?: string; vue?: string }>;
}) {
  const { projet_id, date, vue } = await searchParams;
  if (!projet_id || !date) {
    return <p className="text-text-muted">Choisis un projet et une date.</p>;
  }
  await requireProjetAccess(projet_id);
  const isTrombi = vue === "trombi";

  const supabase = createAdminClient();
  const [{ data: projet }, { data: journee }] = await Promise.all([
    supabase.from("projets").select("nom").eq("id", projet_id).single(),
    supabase.from("casting_presentiel_journees").select("id, lieu, pause_debut, pause_fin").eq("projet_id", projet_id).eq("date", date).single(),
  ]);

  if (!journee) {
    return <p className="text-text-muted">Cette journée n&apos;existe pas.</p>;
  }

  const [{ data: entries }, { data: creneaux }] = await Promise.all([
    supabase
      .from("casting_presentiel_entries")
      .select("id, creneau_id, figurant_id, role_id, notes, figurants(prenom, nom, telephone), casting_roles!casting_presentiel_entries_role_id_fkey(nom)")
      .eq("journee_id", journee.id)
      .returns<EntryRow[]>(),
    supabase
      .from("casting_presentiel_creneaux")
      .select("id, heure_debut, heure_fin, capacite")
      .eq("journee_id", journee.id)
      .order("heure_debut")
      .returns<Creneau[]>(),
  ]);

  const rows = trierParNom(entries ?? [], (e) => e.figurants);
  const sansCreneau = rows.filter((r) => !r.creneau_id);
  const [photosByFigurant, { data: entreesProjet }] = await Promise.all([
    getPhotosByFigurantId(rows.map((r) => r.figurant_id)),
    supabase.from("casting_entries").select("id, figurant_id, role_id, photo_vignette_id").eq("projet_id", projet_id).in("figurant_id", idsOrNone(rows.map((r) => r.figurant_id))),
  ]);
  const entreesDuProjet = new Set((entreesProjet ?? []).map((e) => e.id as string));
  // Même photo que sur la carte du Casting (même personne, même rôle).
  const carteParPersonneRole = new Map(
    (entreesProjet ?? []).map((e) => [`${e.figurant_id}:${e.role_id}`, { id: e.id as string, photo_vignette_id: (e.photo_vignette_id as string | null) ?? null }])
  );
  const portraitUrl = (r: EntryRow) =>
    portraitPresentiel(
      photosByFigurant.get(r.figurant_id),
      projet_id,
      entreesDuProjet,
      r.role_id ? (carteParPersonneRole.get(`${r.figurant_id}:${r.role_id}`) ?? null) : null
    );

  const jour = date;
  const baseUrl = `/casting/presentiel/journee/planning?projet_id=${projet_id}&date=${jour}`;

  const creneauParId = new Map((creneaux ?? []).map((c) => [c.id, c]));
  // Feuilles de la vue Liste : les créneaux dans l'ordre de la journée, puis les profils sans créneau.
  // La pause déjeuner (réglée avec les créneaux) se glisse à son heure parmi les créneaux.
  const pause = pauseDe(journee.pause_debut, journee.pause_fin);
  const blocsCreneaux: BlocPlanning<EntryRow>[] = (creneaux ?? []).map((c) => ({ cle: c.id, lignes: rows.filter((r) => r.creneau_id === c.id) }));
  const ouPause = pause ? indexDeLaPause(creneaux ?? [], pause) : -1;
  const blocs: BlocPlanning<EntryRow>[] = [
    ...(pause ? [...blocsCreneaux.slice(0, ouPause), { cle: PAUSE, lignes: [] }, ...blocsCreneaux.slice(ouPause)] : blocsCreneaux),
    ...(sansCreneau.length > 0 ? [{ cle: SANS_CRENEAU, lignes: sansCreneau }] : []),
  ];
  const pages = paginerPlanning(blocs, MESURES);
  const heures = (creneaux ?? []).filter((c) => rows.some((r) => r.creneau_id === c.id));
  const lieu = journee.lieu;

  // En-tête de la feuille : grand sur la première, une ligne sur les suivantes.
  const enTete = (compact = false) =>
    compact ? (
      <div className="flex items-baseline justify-between gap-4 pb-1">
        <span className="font-display text-xl font-bold leading-none text-black">Planning du casting</span>
        <span className="text-xs text-gray-700">
          <strong className="text-black">{projet?.nom}</strong> · <span className="inline-block first-letter:uppercase">{formatDateLong(jour)}</span>
        </span>
      </div>
    ) : (
      <div className="flex items-start justify-between gap-6">
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-gray-600">Casting présentiel</span>
          <span className="font-display text-[40px] font-bold leading-[0.95] text-black">Planning du casting</span>
          <span className="mt-1 line-clamp-2 break-words text-lg font-bold leading-tight text-black">{projet?.nom}</span>
          <span className="text-sm text-gray-800 first-letter:uppercase">{formatDateLong(jour)}</span>
          {lieu && <span className="line-clamp-2 break-words text-sm text-gray-800">{lieu}</span>}
        </div>
        <div className="flex shrink-0 flex-col items-center gap-0.5 rounded-[22px] bg-gray-100 px-5 py-3 text-center">
          <span className="font-display text-3xl font-bold leading-none text-black">{rows.length}</span>
          <span className="text-[11px] font-semibold text-black">profil{rows.length > 1 ? "s" : ""}</span>
          {heures.length > 0 && (
            <span className="mt-1 text-[11px] text-gray-700">
              {heureCourte(heures[0].heure_debut)} → {heureCourte(heures[heures.length - 1].heure_fin)}
            </span>
          )}
        </div>
      </div>
    );

  const carteTrombi = (r: EntryRow) => (
    <div key={r.id} className="flex w-24 flex-col items-center gap-0.5 text-center">
      <div className={`relative h-32 w-24 ${CLASSE_PHOTO_TROMBI}`}>
        {portraitUrl(r) && <Image src={portraitUrl(r)!} alt="" fill sizes="96px" className="object-cover" />}
      </div>
      <span className={`block w-24 break-words ${CLASSE_NOM_TROMBI}`}>{r.figurants ? nomComplet(r.figurants) : "—"}</span>
      {r.casting_roles?.nom && <span className="block w-24 break-words text-[8px] leading-tight text-gray-600">{r.casting_roles.nom}</span>}
    </div>
  );

  // Une personne sur le fil de la journée : photo, nom, rôle, téléphone, et des lignes pour noter à la main.
  const carteProfil = (r: EntryRow) => (
    <div key={r.id} className="flex items-center gap-3 rounded-[18px] bg-gray-100 px-2.5" style={{ height: HAUTEUR_CARTE }}>
      <div className="relative h-[68px] w-[54px] shrink-0 overflow-hidden rounded-[12px] bg-white">
        {portraitUrl(r) && <Image src={portraitUrl(r)!} alt="" fill sizes="54px" className="object-cover" />}
      </div>
      <div className="flex w-[210px] shrink-0 flex-col gap-0.5">
        <span className="line-clamp-2 break-words text-[15px] font-bold leading-tight text-black">{r.figurants ? nomComplet(r.figurants) : "—"}</span>
        {r.casting_roles?.nom && <span className="line-clamp-1 break-words text-[12px] font-semibold leading-tight text-black">{r.casting_roles.nom}</span>}
        {r.figurants?.telephone && <span className="truncate text-[11px] leading-tight text-gray-700">{r.figurants.telephone}</span>}
      </div>
      <div className="flex min-w-0 flex-1 flex-col self-stretch py-2">
        <span className="text-[9px] font-bold uppercase leading-[12px] tracking-[0.16em] text-gray-600">Notes</span>
        <div className="relative flex-1">
          {LIGNES_NOTES.map((i) => (
            <span key={i} className="absolute inset-x-0 border-b border-dotted border-gray-500" style={{ top: 17 + i * 18 }} />
          ))}
          {r.notes?.trim() && (
            <span className="relative line-clamp-2 break-words text-[11px] italic leading-[18px] text-gray-800">{r.notes.trim()}</span>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      <BandeauProjet
        className="print-hide"
        surtitre={
          <>
            <ButtonLink variant="ghost" taille="petit" className="normal-case tracking-normal" href={`/casting?journee=${jour}`}>
              ← Retour à la journée
            </ButtonLink>
            📄 Planning du casting présentiel
          </>
        }
        nom={projet?.nom ?? ""}
        infos={<span className="text-xl font-semibold text-text first-letter:uppercase">📅 {formatDateLong(jour)}</span>}
        actions={
          <>
            <ButtonLink href={baseUrl} variant={isTrombi ? "secondary" : "primary"}>
              Liste
            </ButtonLink>
            <ButtonLink href={`${baseUrl}&vue=trombi`} variant={isTrombi ? "primary" : "secondary"}>
              Trombi
            </ButtonLink>
            <DownloadPdfButton filename={`casting-presentiel-${jour}${isTrombi ? "-trombi" : ""}.pdf`} />
            <PrintButton />
          </>
        }
      />

      {isTrombi ? (
        <PrintSheet>
          <div className="flex flex-col gap-5">
            {enTete()}
            {(creneaux ?? []).length === 0 && sansCreneau.length === 0 && (
              <p className="text-sm text-gray-500">Aucun créneau calibré pour cette journée.</p>
            )}
            <div className="flex flex-wrap gap-x-5 gap-y-3">
              {(creneaux ?? []).map((c, i) => {
                const assigned = rows.filter((r) => r.creneau_id === c.id);
                return (
                  <Fragment key={c.id}>
                    {pause && i === ouPause && (
                      <EnTeteGroupeTrombi>
                        🍽 Pause déjeuner · {pause.debut} – {pause.fin}
                      </EnTeteGroupeTrombi>
                    )}
                    <EnTeteGroupeTrombi>
                      {heureCourte(c.heure_debut)} – {heureCourte(c.heure_fin)} · {assigned.length}/{c.capacite}
                    </EnTeteGroupeTrombi>
                    {assigned.length === 0 && <p className="w-full text-xs text-gray-500">Personne sur ce créneau.</p>}
                    {assigned.map((r) => carteTrombi(r))}
                  </Fragment>
                );
              })}
              {pause && ouPause === (creneaux ?? []).length && (
                <EnTeteGroupeTrombi>
                  🍽 Pause déjeuner · {pause.debut} – {pause.fin}
                </EnTeteGroupeTrombi>
              )}
              {sansCreneau.length > 0 && (
                <>
                  <EnTeteGroupeTrombi>Sans créneau · {sansCreneau.length}</EnTeteGroupeTrombi>
                  {sansCreneau.map((r) => carteTrombi(r))}
                </>
              )}
            </div>
          </div>
        </PrintSheet>
      ) : pages.length === 0 ? (
        <PrintSheet>
          <div className="flex flex-col gap-5">
            {enTete()}
            <p className="text-sm text-gray-500">Personne n&apos;est prévu sur cette journée pour le moment.</p>
          </div>
        </PrintSheet>
      ) : (
        pages.map((page, pageIndex) => (
          <PrintSheet
            key={pageIndex}
            fixedHeight
            className="break-after-page print:break-after-page"
            pageLabel={pages.length > 1 ? `${pageIndex + 1} / ${pages.length}` : undefined}
          >
            <div className="flex flex-col gap-6">
              {enTete(pageIndex > 0)}
              <div className="flex flex-col" style={{ gap: ESPACE_CRENEAUX }}>
                {page.map((bloc, i) => {
                  const c = creneauParId.get(bloc.cle);
                  if (bloc.cle === PAUSE && pause) {
                    return (
                      <div key={`${bloc.cle}-${i}`} className="grid grid-cols-[96px_minmax(0,1fr)]">
                        <div className="flex flex-col gap-0.5 pt-2">
                          <span className="font-display text-[28px] font-bold leading-none text-black">{pause.debut}</span>
                          <span className="text-[11px] leading-tight text-gray-600">jusqu&apos;à {pause.fin}</span>
                        </div>
                        <div className="flex flex-col border-l-2 border-gray-300 pl-4">
                          <div
                            className="flex items-center gap-2 rounded-[18px] border-2 border-dashed border-gray-500 px-4 text-[15px] font-bold text-black"
                            style={{ height: 44 }}
                          >
                            🍽 Pause déjeuner
                          </div>
                        </div>
                      </div>
                    );
                  }
                  return (
                    <div key={`${bloc.cle}-${i}`} className="grid grid-cols-[96px_minmax(0,1fr)]">
                      <div className="flex flex-col gap-0.5 pt-2">
                        {c ? (
                          <>
                            <span className="font-display text-[28px] font-bold leading-none text-black">{heureCourte(c.heure_debut)}</span>
                            <span className="text-[11px] leading-tight text-gray-600">jusqu&apos;à {heureCourte(c.heure_fin)}</span>
                          </>
                        ) : (
                          <span className="font-display text-[15px] font-bold leading-tight text-black">Sans créneau</span>
                        )}
                        {bloc.suite && <span className="text-[10px] font-semibold text-gray-600">(suite)</span>}
                      </div>
                      <div className="flex flex-col gap-2 border-l-2 border-gray-300 pl-4">
                        {bloc.lignes.length === 0 ? (
                          <div className="flex items-center text-xs text-gray-500" style={{ height: 44 }}>
                            Personne sur ce créneau.
                          </div>
                        ) : (
                          bloc.lignes.map((r) => carteProfil(r))
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </PrintSheet>
        ))
      )}
    </div>
  );
}
