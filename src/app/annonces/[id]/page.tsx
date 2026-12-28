import { BoutonEnvoiConfirme } from "@/components/ui/confirmation";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import Link from "@/components/ui/lien";
import { createAdminClient } from "@/lib/supabase/admin";
import { Card, Badge } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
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
import { BackLink } from "@/components/ui/back-link";
import type { AnnonceAvecProjet } from "@/lib/annonces/types";
import { deleteAnnonce } from "@/lib/annonces/actions";
import { getQuestionTemplates } from "@/lib/annonces/questions";
import { getAnnonceQuestions, getAnnonceProfils } from "@/lib/annonces/data";
import { getAnnonceDates } from "@/lib/annonces/data";
import { texteDiffusionAnnonce } from "@/lib/annonces/texte-diffusion";
import { formatDateShort } from "@/lib/format-date";
import { requireProjetAccess } from "@/lib/auth/session";
import { RoleCastingLie } from "@/components/annonces/role-casting-lie";

export default async function AnnonceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = createAdminClient();

  const { data: annonce } = await supabase
    .from("annonces")
    .select("*, projets(nom, confidentiel, nom_code)")
    .eq("id", id)
    .single<AnnonceAvecProjet>();

  if (!annonce) notFound();
  await requireProjetAccess(annonce.projet_id);
  const { data: rolesCasting } = await supabase
    .from("casting_roles")
    .select("id, nom, categorie_cachet")
    .eq("projet_id", annonce.projet_id)
    .returns<{ id: string; nom: string; categorie_cachet: "role" | "silhouette" | "doublure" }[]>();

  const requestHeaders = await headers();
  const host = requestHeaders.get("host");
  const protoProxy = requestHeaders.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const protocol = protoProxy === "http" || protoProxy === "https" ? protoProxy : host?.startsWith("localhost") || host?.startsWith("127.0.0.1") ? "http" : "https";
  const publicUrl = `${protocol}://${host}/postuler/${annonce.public_token}`;

  const { count: candidatureCount } = await supabase
    .from("candidatures")
    .select("id", { count: "exact", head: true })
    .eq("annonce_id", id);

  const [questions, templates, dates, moodboardPhotos, qrCodeDataUrl, profils] = await Promise.all([
    getAnnonceQuestions(id),
    getQuestionTemplates(id),
    getAnnonceDates(id),
    getAnnoncePhotos(supabase, id),
    generateQrCodeDataUrl(publicUrl),
    getAnnonceProfils(id),
  ]);

  const boundDeleteAnnonce = deleteAnnonce.bind(null, id);

  const shareText = texteDiffusionAnnonce(annonce, publicUrl);

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <BackLink href="/annonces" label="Annonces" />

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="min-w-0 break-words text-3xl font-semibold">{annonce.titre}</h1>
            <Badge tone={annonce.statut === "ouverte" ? "turquoise" : "default"}>
              {annonce.statut === "ouverte" ? "Ouverte" : "Fermée"}
            </Badge>
            {annonce.en_ligne === false && <Badge tone="yellow">🙈 Masquée</Badge>}
            {annonce.vip && <Badge>⭐ VIP · lien seulement</Badge>}
          </div>
          <p className="mt-1 text-text-muted">
            {annonce.projets?.nom}
            {annonce.date_recherchee ? ` · ${formatDateShort(annonce.date_recherchee)}` : ""}
            {annonce.lieu ? ` · ${annonce.lieu}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <ButtonLink href={`/candidatures?annonce_id=${id}`}>Voir les candidatures</ButtonLink>
          <ButtonLink href={`/annonces/${id}/modifier`} variant="secondary">
            Modifier
          </ButtonLink>
          <form action={boundDeleteAnnonce}>
            <BoutonEnvoiConfirme variant="ghost" demande={{ titre: "Supprimer cette annonce ?", detail: "Les candidatures reçues pour cette annonce sont supprimées avec elle." }}>
              Supprimer
            </BoutonEnvoiConfirme>
          </form>
        </div>
      </div>

      <RoleCastingLie annonceId={id} roles={rolesCasting ?? []} roleId={annonce.casting_role_id ?? null} />

      {annonce.en_ligne === false && (
        <BandeauAnnonceMasquee
          id={id}
          titre={annonce.titre}
          detail={[annonce.projets?.nom, annonce.date_recherchee ? formatDateShort(annonce.date_recherchee) : null, annonce.lieu].filter(Boolean).join(" · ")}
        />
      )}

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
          <div className="flex flex-wrap gap-2">
            {annonce.en_ligne !== false && <MasquerAnnonceButton id={id} />}
            <ToggleStatutButton id={id} statut={annonce.statut} />
          </div>
        </div>
      </Card>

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
          <h2 className="text-lg font-semibold">Questions</h2>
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

      <ButtonLink variant="ghost" taille="petit" className="self-start" href={`/projets/${annonce.projet_id}`}>
        Voir le projet →
      </ButtonLink>
    </div>
  );
}
