import { Fragment } from "react";
import { comparerNoms } from "@/lib/noms";
import { createAdminClient } from "@/lib/supabase/admin";
import { sortiesDuProjet } from "@/lib/bookings/sorties";
import { visibleCostumeProjet } from "@/lib/bookings/sorties-regles";
import { resolvePartageToken, getDocOptions, accueilLien } from "@/lib/partage/data";
import { commentairesProfilsDuLien, type CommentaireProfilDoc } from "@/lib/partage/suivi";
import { CommentairesProfilPartage } from "@/components/partage/commentaires-profil-partage";
import {
  getPhotosByFigurantId,
  pickFichePhotos,
  getCachetFonctionByFigurant,
  getProjetBookingDatesByFigurant,
  type FutureBooking,
} from "@/lib/documents/data";
import { computeAge } from "@/lib/documents/fields";
import { PrintSheet } from "@/components/documents/print-sheet";
import { PrintButton } from "@/components/documents/print-button";
import { DownloadPdfButton } from "@/components/documents/download-pdf-button";
import { MensurationSheet } from "@/components/documents/mensuration-sheet";
import { formatDateShort } from "@/lib/format-date";
import { projetNomPublic } from "@/lib/projets/types";
import type { Figurant } from "@/lib/figurants/types";
import { LangToggle } from "@/components/partage/lang-toggle";
import { t, tCachet, parseLang } from "@/lib/i18n/partage";

import { ButtonLink } from "@/components/ui/button";
type EssayageRow = {
  figurant_id: string;
  numero_costume: string | null;
  heure: string | null;
  creneau_id: string | null;
};

export default async function PartageEssayagesFichesPage({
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

  const supabase = createAdminClient();
  let essayagesQuery = supabase
    .from("essayages")
    .select("figurant_id, numero_costume, heure, creneau_id")
    .eq("projet_id", projet.id)
    // Même règle que le planning : pas de fiche pour une personne dont
    // l'essayage n'est encore qu'une proposition.
    .in("statut", ["confirmé", "fait"]);
  if (date) essayagesQuery = essayagesQuery.eq("date", date);
  const { data: essayagesRaw } = await essayagesQuery.returns<EssayageRow[]>();

  const numeroCostumeByFigurant = new Map<string, string | null>();
  const heureByFigurant = new Map<string, { heure: string | null; creneau_id: string | null }>();
  // Lien costume : seulement les personnes confirmées sur le projet (jamais quelqu'un en PER ou proposé).
  const sorties = projet.lienCostume ? await sortiesDuProjet(projet.id) : null;
  for (const e of (essayagesRaw ?? []).filter((x) => !sorties || visibleCostumeProjet(sorties, x.figurant_id))) {
    if (!numeroCostumeByFigurant.has(e.figurant_id) || e.numero_costume) {
      numeroCostumeByFigurant.set(e.figurant_id, e.numero_costume);
    }
    if (!heureByFigurant.has(e.figurant_id)) {
      heureByFigurant.set(e.figurant_id, { heure: e.heure, creneau_id: e.creneau_id });
    }
  }
  const figurantIds = Array.from(numeroCostumeByFigurant.keys());

  const creneauIds = Array.from(heureByFigurant.values())
    .map((h) => h.creneau_id)
    .filter((id): id is string => !!id);
  const { data: creneauxRaw } =
    creneauIds.length > 0
      ? await supabase.from("essayage_creneaux").select("id, heure_debut").in("id", creneauIds)
      : { data: [] as { id: string; heure_debut: string }[] };
  const heureDebutByCreneau = new Map((creneauxRaw ?? []).map((c) => [c.id, c.heure_debut]));

  function effectiveHeure(figurantId: string): string {
    const h = heureByFigurant.get(figurantId);
    if (!h) return "";
    if (h.creneau_id && heureDebutByCreneau.has(h.creneau_id)) return heureDebutByCreneau.get(h.creneau_id)!;
    return h.heure ?? "";
  }

  const { data: figurantsRaw } = await supabase
    .from("figurants")
    .select("*")
    .in("id", figurantIds)
    .returns<Figurant[]>();

  // Triées par heure d'arrivée quand on filtre sur une journée précise —
  // sinon (vue tous jours confondus) l'ordre alphabétique reste plus lisible.
  const figurants = (figurantsRaw ?? []).sort((a, b) =>
    date
      ? effectiveHeure(a.id).localeCompare(effectiveHeure(b.id)) || comparerNoms(a, b)
      : comparerNoms(a, b)
  );

  // Réglages du lien : ce que l'équipe a retiré n'est ni lu, ni affiché.
  const options = await getDocOptions({ token, type: "essayages" });
  const [photosByFigurant, cachetFonctionByFigurant, bookingDatesByFigurant, commentairesParProfil] = await Promise.all([
    getPhotosByFigurantId(figurantIds),
    getCachetFonctionByFigurant(projet.id, figurantIds),
    options.autresDates ? getProjetBookingDatesByFigurant(projet.id, figurantIds) : Promise.resolve(new Map<string, FutureBooking[]>()),
    options.commentairesProfil ? commentairesProfilsDuLien(token) : Promise.resolve({} as Record<string, CommentaireProfilDoc[]>),
  ]);

  return (
    <div className="flex flex-col gap-4">
      <ButtonLink variant="ghost" taille="petit" className="print-hide self-start"
        href={accueilLien(token, "essayages", projet.lienCostume, lang)}
      >
        {t(lang, "retour_planning")}
      </ButtonLink>

      <div className="print-hide flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">
          {t(lang, "fiches_mensuration_titre")} — {projetNomPublic(projet)}
          {date ? ` — ${formatDateShort(date)}` : ""}
        </h1>
        <div className="flex flex-wrap items-center gap-3">
          <LangToggle lang={lang} basePath={`/partage/essayages/${token}/fiches`} otherParams={{ date }} />
          <DownloadPdfButton
            filename={`fiches-mensuration-${projetNomPublic(projet)}${date ? `-${date}` : ""}.pdf`}
            orientation="landscape"
            lang={lang}
          />
          <PrintButton lang={lang} />
        </div>
      </div>

      <p className="print-hide text-sm text-text-muted md:hidden">
        {lang === "en" ? "This preview is scaled down. Download the PDF or print it for a readable document." : "Cet aperçu est réduit. Télécharge le PDF ou imprime-le pour lire le document confortablement."}
      </p>

      {figurants.length === 0 && (
        <PrintSheet orientation="landscape">
          <p className="py-6 text-center text-gray-500">{t(lang, "aucun_essayage")}</p>
        </PrintSheet>
      )}

      {figurants.map((f) => {
        const photos = pickFichePhotos(photosByFigurant.get(f.id), projet.id);
        const age = computeAge(f.date_naissance);
        const { cachet, fonction } = cachetFonctionByFigurant.get(f.id) ?? { cachet: null, fonction: null };
        const coordonnees = [
          options.contacts ? f.telephone : null,
          options.contacts ? f.email : null,
          options.ville ? f.ville : null,
          options.age && age !== null ? `${age} ${t(lang, "ans")}` : null,
          fonction,
        ].filter(Boolean);

        return (
          <Fragment key={f.id}>
          <PrintSheet orientation="landscape">
            <div className="break-after-page">
              <MensurationSheet
                figurant={f}
                photos={photos}
                lang={lang}
                header={
                  coordonnees.length > 0 ? (
                    <p className="mt-0.5 text-sm text-gray-600">{coordonnees.join(" · ")}</p>
                  ) : undefined
                }
                extraRows={[[t(lang, "cachet"), tCachet(lang, cachet) ?? "—"]]}
                numeroCostume={numeroCostumeByFigurant.get(f.id) ?? null}
                futureBookings={bookingDatesByFigurant.get(f.id) ?? []}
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
