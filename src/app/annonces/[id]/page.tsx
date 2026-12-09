import { notFound } from "next/navigation";
import { headers } from "next/headers";
import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { Card, Badge } from "@/components/ui/card";
import { Button, ButtonLink } from "@/components/ui/button";
import { CopyLink } from "@/components/annonces/copy-link";
import { CopyAnnonceText } from "@/components/annonces/copy-annonce-text";
import { AffichePublier } from "@/components/annonces/affiche-publier";
import { ToggleStatutButton } from "@/components/annonces/toggle-statut-button";
import { BandeauAnnonceMasquee, MasquerAnnonceButton } from "@/components/annonces/en-ligne";
import { QuestionsManager } from "@/components/annonces/questions-manager";
import { ProfilsManager } from "@/components/annonces/profils-manager";
import { DatesManager } from "@/components/annonces/dates-manager";
import { MoodboardPanel } from "@/components/annonces/moodboard-panel";
import { getAnnoncePhotos } from "@/lib/annonces/moodboard";
import { generateQrCodeDataUrl } from "@/lib/annonces/qrcode";
import type { AnnonceAvecProjet } from "@/lib/annonces/types";
import { deleteAnnonce } from "@/lib/annonces/actions";
import { getQuestionTemplates } from "@/lib/annonces/questions";
import { getAnnonceQuestions, getAnnonceProfils } from "@/lib/annonces/data";
import { getAnnonceDates } from "@/lib/annonces/data";
import { formatDateShort } from "@/lib/format-date";
import { projetNomPublic } from "@/lib/projets/types";
import { requireProjetAccess, getCurrentProfile } from "@/lib/auth/session";
import { hasSectionAccess } from "@/lib/auth/sections";
import { EnteteAnnonce } from "@/components/annonces/entete-annonce";

export default async function AnnonceDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ vue?: string }>;
}) {
  const { id } = await params;
  // Onglets de l'annonce (fusion Annonces + Candidatures) : 📄 L'annonce par défaut, 📣 Diffuser avec ?vue=diffuser.
  const vue = (await searchParams).vue === "diffuser" ? "diffuser" : "annonce";
  const supabase = createAdminClient();

  const { data: annonce } = await supabase
    .from("annonces")
    .select("*, projets(nom, confidentiel, nom_code)")
    .eq("id", id)
    .single<AnnonceAvecProjet>();

  if (!annonce) notFound();
  await requireProjetAccess(annonce.projet_id);

  const requestHeaders = await headers();
  const host = requestHeaders.get("host");
  const protoProxy = requestHeaders.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const protocol = protoProxy === "http" || protoProxy === "https" ? protoProxy : host?.startsWith("localhost") || host?.startsWith("127.0.0.1") ? "http" : "https";
  const publicUrl = `${protocol}://${host}/postuler/${annonce.public_token}`;

  const profile = await getCurrentProfile();
  const [{ count: candidatureCount }, { count: enCours }] = await Promise.all([
    supabase.from("candidatures").select("id", { count: "exact", head: true }).eq("annonce_id", id),
    // Même compte que l'onglet 📥 Candidatures : hors profils déjà envoyés en booking.
    supabase.from("candidatures").select("id", { count: "exact", head: true }).eq("annonce_id", id).is("envoyee_en_booking_le", null),
  ]);

  const [questions, templates, dates, moodboardPhotos, qrCodeDataUrl, profils] = await Promise.all([
    getAnnonceQuestions(id),
    getQuestionTemplates(id),
    getAnnonceDates(id),
    getAnnoncePhotos(supabase, id),
    generateQrCodeDataUrl(publicUrl),
    getAnnonceProfils(id),
  ]);

  const boundDeleteAnnonce = deleteAnnonce.bind(null, id);

  const shareLines = [
    annonce.titre,
    [projetNomPublic(annonce.projets), annonce.lieu, annonce.date_recherchee ? formatDateShort(annonce.date_recherchee) : null]
      .filter(Boolean)
      .join(" · "),
  ];
  if (annonce.description) shareLines.push("", annonce.description);
  shareLines.push("", `Merci de suivre ce lien pour postuler : ${publicUrl}`);
  const shareText = shareLines.join("\n");

  return (
    <div className="flex flex-col gap-6">
      <EnteteAnnonce
        annonce={annonce}
        projetNom={projetNomPublic(annonce.projets) || null}
        actif={vue}
        nbCandidatures={enCours ?? 0}
        accesCandidatures={hasSectionAccess(profile, "/candidatures")}
        accesAnnonce
        infos={
          <>
            {annonce.date_recherchee && <span>🗓️ {formatDateShort(annonce.date_recherchee)}</span>}
            {annonce.lieu && <span>📍 {annonce.lieu}</span>}
          </>
        }
        actions={
          <>
            {annonce.en_ligne !== false && <MasquerAnnonceButton id={id} />}
            <ToggleStatutButton id={id} statut={annonce.statut} />
          </>
        }
      />

      {annonce.en_ligne === false && <BandeauAnnonceMasquee id={id} />}

      {vue === "diffuser" ? (
        <div className="flex max-w-3xl flex-col gap-6">
        <Card className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Lien public à diffuser</h2>
          {annonce.en_ligne === false && (
            <p className="text-sm text-text-muted">
              Tant que l&apos;annonce est masquée, ce lien montre « pas encore en ligne » aux candidat·es. Toi et
              l&apos;équipe, vous voyez un aperçu du formulaire.
            </p>
          )}
          <CopyLink url={publicUrl} />
          <CopyAnnonceText text={shareText} />
          <div className="flex flex-wrap items-center gap-4 border-t border-border pt-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- data URL générée côté serveur, pas une image optimisable */}
            <img src={qrCodeDataUrl} alt="QR code vers l'annonce" width={96} height={96} className="rounded-lg" />
            <div className="flex flex-col gap-2">
              <a
                href={qrCodeDataUrl}
                download={`qr-${id}.png`}
                className="rounded-full border border-border-strong px-4 py-2 text-sm font-medium text-text hover:border-coral/60 hover:text-text"
              >
                Télécharger le QR code
              </a>
            </div>
          </div>
          <AffichePublier annonceId={id} titre={annonce.titre} texte={shareText} />
          <div className="flex items-center justify-between">
            <p className="flex items-center gap-2 text-sm text-text-muted">
              <Link href={`/candidatures?annonce_id=${id}`} className="text-coral hover:underline">
                {candidatureCount ?? 0}
                {annonce.limite_candidatures !== null ? `/${annonce.limite_candidatures}` : ""} candidature
                {(candidatureCount ?? 0) > 1 ? "s" : ""} reçue{(candidatureCount ?? 0) > 1 ? "s" : ""} →
              </Link>
              {annonce.limite_candidatures !== null && (candidatureCount ?? 0) >= annonce.limite_candidatures && (
                <Badge tone="danger">Complet</Badge>
              )}
            </p>
          </div>
        </Card>
        </div>
      ) : (
        <div className="flex max-w-3xl flex-col gap-6">
          <div className="flex flex-wrap gap-3">
            <ButtonLink href={`/annonces/${id}/modifier`} variant="secondary">
              ✏️ Modifier le titre, la description, les dates…
            </ButtonLink>
            <form action={boundDeleteAnnonce}>
              <Button type="submit" variant="ghost">
                Supprimer l&apos;annonce
              </Button>
            </form>
          </div>
          {annonce.description && (
            <Card className="flex flex-col gap-2">
              <h2 className="text-lg font-semibold">Description</h2>
              <p className="text-sm whitespace-pre-wrap">{annonce.description}</p>
            </Card>
          )}

          <MoodboardPanel annonceId={id} photos={moodboardPhotos} />

          <Card className="flex flex-col gap-3">
            <div>
              <h2 className="text-lg font-semibold">Profils recherchés</h2>
              <p className="text-sm text-text-muted">
                Facultatif. La personne coche le ou les profils pour lesquels elle postule ; Candidatures affiche un onglet par
                profil. « À deux » : elle saisit aussi son ou sa partenaire (une seule candidature, deux fiches).
              </p>
            </div>
            <ProfilsManager annonceId={id} profils={profils} />
          </Card>

          <Card className="flex flex-col gap-3">
            <div>
              <h2 className="text-lg font-semibold">Questions (Oui/Non)</h2>
              <p className="text-sm text-text-muted">
                Posées aux candidats sur le formulaire public, en plus du message obligatoire.
              </p>
            </div>
            <QuestionsManager annonceId={id} questions={questions} templates={templates} />
          </Card>

          <Card className="flex flex-col gap-3">
            <div>
              <h2 className="text-lg font-semibold">Dates de disponibilité à demander</h2>
              <p className="text-sm text-text-muted">
                Ajoute des jours un par un, ou toute une période de tournage (du … au …).
              </p>
            </div>
            <DatesManager annonceId={id} dates={dates} disposParCalendrier={annonce.dispos_par_calendrier} />
          </Card>
        </div>
      )}


      <ButtonLink variant="ghost" taille="petit" className="self-start" href={`/projets/${annonce.projet_id}`}>
        Voir le projet →
      </ButtonLink>
    </div>
  );
}
