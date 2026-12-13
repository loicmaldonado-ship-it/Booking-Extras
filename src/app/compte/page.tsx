import { getGuardiansForVerifiedCandidate } from "@/lib/minors/data";
import { nomComplet } from "@/lib/noms";
import Link from "@/components/ui/lien";
import { redirect } from "next/navigation";
import { Card, Badge } from "@/components/ui/card";
import { ZoomableImage } from "@/components/ui/zoomable-image";
import { computeAge } from "@/lib/documents/fields";
import { galleryIndexOfUrl, toGalleryPhotos } from "@/lib/figurants/photo-labels";
import { Logo } from "@/components/ui/logo";
import { getCurrentFigurant } from "@/lib/candidats/session";
import { LogoutForm } from "@/components/candidats/logout-form";
import { MotDePasseForm } from "@/components/candidats/mot-de-passe-form";
import { CONTACT_SUPPORT_EMAIL, MENTION_SUPPORT_PAS_CANDIDATURE } from "@/lib/legal/contact";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCachedSignedUrls } from "@/lib/supabase/signed-urls";
import { OngletsCompte } from "@/components/candidats/onglets-compte";
import { MessageThread } from "@/components/candidats/message-thread";
import { PushSubscribe } from "@/components/candidats/push-subscribe";
import { MaFicheForm } from "@/components/candidats/ma-fiche-form";
import { IndisponibilitesPanel } from "@/components/candidats/indisponibilites-panel";
import { MesPhotosPanel } from "@/components/candidats/mes-photos-panel";
import { formatAnnonceDatesLabel, formatDateLong } from "@/lib/format-date";
import { projetNomPublic } from "@/lib/projets/types";
import { demandesOuvertesDuFigurant } from "@/lib/tenues/data";
import { getAnnonceDates } from "@/lib/annonces/data";
import { getProjetOwnerNames } from "@/lib/projets/signature";
import type { FigurantMessage } from "@/lib/candidats/types";
import { LIEN_BANDE_DEMO, LIEN_INSTAGRAM, type Figurant, type FigurantPhoto } from "@/lib/figurants/types";

import { ButtonLink } from "@/components/ui/button";
export const dynamic = "force-dynamic";

type CandidatureCompte = { id: string; annonce_id: string; created_at: string };
type AnnonceCandidature = {
  id: string;
  titre: string;
  lieu: string | null;
  statut: string;
  public_token: string;
  projets: { nom: string; confidentiel: boolean; nom_code: string | null } | null;
};

type AnnonceOuverte = {
  id: string;
  titre: string;
  lieu: string | null;
  date_recherchee: string | null;
  public_token: string;
  types_cachet: string[];
  projet_id: string;
  projets: { nom: string; confidentiel: boolean; nom_code: string | null } | null;
};

export default async function CompteCandidatPage({
  searchParams,
}: {
  searchParams: Promise<{ bienvenue?: string; onglet?: string }>;
}) {
  const { bienvenue, onglet } = await searchParams;
  const session = await getCurrentFigurant();

  if (!session) {
    redirect("/compte/connexion");
  }

  const [guardians, tenues] = await Promise.all([getGuardiansForVerifiedCandidate(session.id), demandesOuvertesDuFigurant(session.id)]);
  const supabase = createAdminClient();
  const [{ data: figurant }, { data: messages }, { data: candidaturesExistantes }, { data: liens }, { data: photosRaw }] =
    await Promise.all([
      supabase.from("figurants").select("*").eq("id", session.id).single<Figurant>(),
      supabase
        .from("figurant_messages")
        .select("*")
        .eq("figurant_id", session.id)
        .order("created_at", { ascending: false })
        .returns<FigurantMessage[]>(),
      supabase.from("candidatures").select("id, annonce_id, created_at").eq("figurant_id", session.id).order("created_at", { ascending: false }).returns<CandidatureCompte[]>(),
      supabase.from("figurant_liens").select("label, url").eq("figurant_id", session.id),
      supabase.from("figurant_photos").select("*").eq("figurant_id", session.id).returns<FigurantPhoto[]>(),
    ]);

  const projetIdsAvecMessage = Array.from(
    new Set((messages ?? []).map((m) => m.projet_id).filter((id): id is string => !!id))
  );
  const { data: projetsMessages } =
    projetIdsAvecMessage.length > 0
      ? await supabase
          .from("projets")
          .select("id, nom, archive, confidentiel, nom_code")
          .in("id", projetIdsAvecMessage)
      : { data: [] as { id: string; nom: string; archive: boolean; confidentiel: boolean; nom_code: string | null }[] };
  // Nom public (nom de code si le projet est confidentiel), comme sur les
  // annonces : les candidat·es ne voient jamais le vrai nom d'un projet confidentiel.
  const projetInfoById: Record<string, { label: string; archive: boolean }> = Object.fromEntries(
    (projetsMessages ?? []).map((p) => [p.id, { label: projetNomPublic(p), archive: p.archive }])
  );

  const photoPaths = Array.from(new Set((photosRaw ?? []).map((p) => p.storage_path))).sort();
  const signedPhotoUrls = await getCachedSignedUrls("figurant-photos", photoPaths);
  const urlByPhotoPath = new Map(signedPhotoUrls.map((s) => [s.path, s.signedUrl ?? null]));
  const photos = (photosRaw ?? []).map((p) => ({
    id: p.id,
    type: p.type,
    url: urlByPhotoPath.get(p.storage_path) ?? undefined,
  }));

  // Portrait en premier (comme dans la Base Profils), sinon la première photo.
  const portrait = photos.find((p) => p.type === "portrait" && p.url) ?? photos.find((p) => p.url);
  const galerie = toGalleryPhotos(
    [...photos].sort((a, b) => Number(b === portrait) - Number(a === portrait)).map((p) => ({ url: p.url ?? null, type: p.type }))
  );

  const { data: indisponibilites } = await supabase
    .from("figurant_indisponibilites")
    .select("date, motif")
    .eq("figurant_id", session.id);

  const lienBandeDemo = (liens ?? []).find((l) => l.label === LIEN_BANDE_DEMO)?.url ?? null;
  const lienInstagram = (liens ?? []).find((l) => l.label === LIEN_INSTAGRAM)?.url ?? null;

  const annonceIdsDejaPostulees = new Set((candidaturesExistantes ?? []).map((c) => c.annonce_id));
  const { data: annoncesCandidatures } = annonceIdsDejaPostulees.size > 0
    ? await supabase.from("annonces")
        .select("id, titre, lieu, statut, public_token, projets(nom, confidentiel, nom_code)")
        .in("id", [...annonceIdsDejaPostulees])
        .returns<AnnonceCandidature[]>()
    : { data: [] as AnnonceCandidature[] };
  const annonceCandidatureById = new Map((annoncesCandidatures ?? []).map((a) => [a.id, a]));

  const { data: annoncesRaw } = await supabase
    .from("annonces")
    .select(
      "id, titre, lieu, date_recherchee, public_token, types_cachet, projet_id, projets(nom, confidentiel, nom_code)"
    )
    .eq("statut", "ouverte")
    .eq("en_ligne", true)
    .order("date_recherchee", { ascending: true, nullsFirst: false })
    .returns<AnnonceOuverte[]>();

  const annonces = (annoncesRaw ?? []).filter((a) => !annonceIdsDejaPostulees.has(a.id));
  const [ownerNames, datesEntries] = await Promise.all([
    getProjetOwnerNames(supabase, annonces.map((a) => a.projet_id)),
    Promise.all(
      annonces.map(async (a) => [a.id, formatAnnonceDatesLabel(await getAnnonceDates(a.id), a.date_recherchee)] as const)
    ),
  ]);
  const datesByAnnonce = new Map(datesEntries);

  if (!figurant) {
    redirect("/compte/connexion");
  }
  const age = computeAge(figurant.date_naissance);
  // Messages de l'équipe pas encore marqués « bien reçu » : l'onglet Messages s'ouvre en premier s'il y en a.
  const nonLus = (messages ?? []).filter((m) => m.sender === "staff" && !m.bien_recu).length;

  return (
    <div className="mx-auto flex flex-col gap-6 py-4">
      <div>
        <Link href="/" aria-label="Accueil Booking Extras" className="inline-block">
          <Logo iconSize={44} />
        </Link>
        <p className="mt-4 text-sm font-medium text-text-muted">Ton espace personnel</p>
      </div>

      <div className="flex items-start gap-4">
        {portrait?.url && (
          <div className="relative h-44 w-36 shrink-0 overflow-hidden rounded-xl border border-border bg-ink-raised-2">
            <ZoomableImage
              src={portrait.url}
              alt="Portrait"
              sizes="144px"
              gallery={galerie}
              index={galleryIndexOfUrl(galerie, portrait.url)}
            />
          </div>
        )}
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold sm:text-3xl">
            {nomComplet(figurant)}
            {age !== null && <span className="font-normal text-text-muted"> · {age} ans</span>}
          </h1>
          <p className="mt-1 text-text-muted">
            {figurant.ville ?? "Ville non renseignée"}
            {figurant.pronom ? ` · ${figurant.pronom}` : ""}
            {figurant.genre ? ` · ${figurant.genre}` : ""}
          </p>
        </div>
      </div>

      {bienvenue && (
        <Card className="border-turquoise/40 bg-turquoise/10">
          <p className="text-sm">
            <strong>Ton compte est créé.</strong> Pour postuler, choisis une annonce dans l&apos;onglet « Annonces » : tes
            infos seront déjà remplies. Tu peux modifier ta fiche et tes photos ici à tout moment.
          </p>
        </Card>
      )}

      {tenues.length > 0 && (
        <Card className="flex flex-col gap-3 border-coral/40">
          <h2 className="text-lg font-semibold">🧥 Propositions de tenues demandées</h2>
          <div className="flex flex-col gap-2">
            {tenues.map((t) => (
              <Link
                key={t.token}
                href={`/tenues/${t.token}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-strong bg-ink px-4 py-3 transition-colors hover:border-coral"
              >
                <span className="flex flex-col">
                  <span className="font-medium">{projetNomPublic(t.projet, "Projet confidentiel")}</span>
                  <span className="text-xs text-text-muted">
                    Journée du {formatDateLong(t.date)} · {t.nbPhotos} photo{t.nbPhotos > 1 ? "s" : ""} envoyée{t.nbPhotos > 1 ? "s" : ""} sur {t.minimum} minimum
                  </span>
                </span>
                <Badge tone={t.nbPhotos >= t.minimum ? "turquoise" : "coral"}>
                  {t.nbPhotos >= t.minimum ? "Voir mes photos →" : "Déposer mes photos →"}
                </Badge>
              </Link>
            ))}
          </div>
        </Card>
      )}

      <OngletsCompte
        initial={onglet ?? (bienvenue ? "annonces" : nonLus > 0 ? "messages" : "fiche")}
        onglets={[
          {
            id: "fiche",
            label: "Ma fiche",
            contenu: (
              <MaFicheForm guardians={guardians} figurant={figurant} lienBandeDemo={lienBandeDemo} lienInstagram={lienInstagram} />
            ),
          },
          { id: "photos", label: "Photos", contenu: <MesPhotosPanel photos={photos} /> },
          {
            id: "annonces",
            label: "Annonces",
            badge: annonces.length,
            contenu: (
              <>
      {annonces.length > 0 ? (
        <Card className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Annonces en cours</h2>
          <div className="flex flex-col gap-2">
            {annonces.map((a) => {
              const chef = ownerNames.get(a.projet_id);
              const dates = datesByAnnonce.get(a.id);
              return (
                <Link
                  key={a.id}
                  href={`/postuler/${a.public_token}`}
                  className="flex flex-col gap-1.5 rounded-xl border border-border bg-ink px-4 py-3 transition-colors hover:border-coral/60"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{a.titre}</span>
                    <Badge tone="coral">Postuler →</Badge>
                  </div>
                  <span className="text-xs text-text-muted">
                    {projetNomPublic(a.projets, "Projet confidentiel")}
                    {chef ? ` · ${chef}` : ""}
                    {a.lieu ? ` · ${a.lieu}` : ""}
                  </span>
                  {dates && (
                    <span className="text-xs text-text-muted">
                      <span className="font-medium text-text">Dates : </span>
                      {dates}
                    </span>
                  )}
                  {a.types_cachet.length > 0 && (
                    <div className="mt-0.5 flex flex-wrap gap-1">
                      {a.types_cachet.map((t) => (
                        <Badge key={t} tone="turquoise">
                          {t}
                        </Badge>
                      ))}
                    </div>
                  )}
                </Link>
              );
            })}
          </div>
        </Card>
      ) : (
                  <Card>
                    <p className="text-sm text-text-muted">Aucune annonce ouverte pour l&apos;instant.</p>
                  </Card>
                )}
              </>
            ),
          },
          {
            id: "candidatures",
            label: "Candidatures",
            badge: (candidaturesExistantes ?? []).length,
            contenu: (
              <>
      <Card className="flex flex-col gap-3" id="mes-candidatures">
        <div>
          <h2 className="text-lg font-semibold">Mes candidatures</h2>
          <p className="mt-1 text-sm text-text-muted">
            Retrouve les annonces auxquelles tu as postulé, y compris celles qui ne sont plus ouvertes.
          </p>
        </div>
        {(candidaturesExistantes ?? []).length === 0 ? (
          <p className="rounded-xl border border-border bg-ink px-4 py-4 text-sm text-text-muted">
            Aucune candidature pour le moment. Découvre les annonces ouvertes ci-dessous pour postuler.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {(candidaturesExistantes ?? []).map((c) => {
              const annonce = annonceCandidatureById.get(c.annonce_id);
              return (
                <li key={c.id} className="rounded-xl border border-border bg-ink px-4 py-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-medium">{annonce?.titre ?? "Annonce retirée"}</p>
                      <p className="mt-1 text-xs text-text-muted">
                        {annonce ? projetNomPublic(annonce.projets, "Projet confidentiel") : "Annonce non disponible"}
                        {annonce?.lieu ? ` · ${annonce.lieu}` : ""}
                      </p>
                    </div>
                    <Badge tone="turquoise">Candidature reçue</Badge>
                  </div>
                  <p className="mt-2 text-xs text-text-muted">
                    Envoyée le {new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" }).format(new Date(c.created_at))}
                    {annonce && annonce.statut !== "ouverte" ? " · Annonce clôturée" : ""}
                  </p>
                  {annonce?.statut === "ouverte" && (
                    <ButtonLink variant="ghost" taille="petit" className="mt-2" href={`/postuler/${annonce.public_token}`}>
                      Revoir l&apos;annonce →
                    </ButtonLink>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <p className="text-xs text-text-muted">
          Le statut « Candidature reçue » confirme son enregistrement. Les décisions internes du casting ne sont pas
          affichées ici tant que l’équipe ne te les a pas communiquées.
        </p>
      </Card>
              </>
            ),
          },
          {
            id: "messages",
            label: "Messages",
            badge: nonLus,
            contenu: (
      <Card className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold">Messages</h2>
        <MessageThread messages={messages ?? []} projetInfoById={projetInfoById} />
      </Card>
            ),
          },
          { id: "dispos", label: "Dispos", contenu: <IndisponibilitesPanel indisponibilites={indisponibilites ?? []} /> },
          {
            id: "reglages",
            label: "Réglages",
            contenu: (
              <>
                <PushSubscribe />
                <MotDePasseForm />
                <LogoutForm />
              </>
            ),
          },
        ]}
      />

      <p className="text-center text-xs text-text-muted">
        Une question sur le site ?{" "}
        <a href={`mailto:${CONTACT_SUPPORT_EMAIL}`} className="text-coral hover:underline">
          {CONTACT_SUPPORT_EMAIL}
        </a>
        . Pour un tournage, réponds directement par email à l&apos;équipe casting.
        <span className="mt-1 block">{MENTION_SUPPORT_PAS_CANDIDATURE}</span>
      </p>
    </div>
  );
}
