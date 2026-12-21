import type { Metadata } from "next";
import { apercu, apercuProjet } from "@/lib/apercu-lien";
import { getGuardiansForVerifiedCandidate } from "@/lib/minors/data";
import Image from "@/components/ui/image";
import Link from "@/components/ui/lien";
import { createAdminClient } from "@/lib/supabase/admin";
import { Card, Badge } from "@/components/ui/card";
import { Logo } from "@/components/ui/logo";
import { ZoomableImage, type GalleryPhoto } from "@/components/ui/zoomable-image";
import { PostulerForm, type PhotoDuCompte } from "@/components/candidatures/postuler-form";
import { getPhotosByFigurantId } from "@/lib/documents/data";
import type { AnnonceAvecProjet } from "@/lib/annonces/types";
import { projetNomPublic } from "@/lib/projets/types";
import { getAnnonceQuestions, getAnnonceProfils } from "@/lib/annonces/data";
import { getAnnonceDates } from "@/lib/annonces/data";
import { getAnnoncePhotos } from "@/lib/annonces/moodboard";
import { getAnnoncePhotoUrl } from "@/lib/projets/annonce-photo";
import { getCurrentFigurant } from "@/lib/candidats/session";
import { formatAnnonceDatesLabel, intituleDatesAnnonce } from "@/lib/format-date";
import { LIEN_BANDE_DEMO } from "@/lib/figurants/types";
import { getProjetOwnerNames } from "@/lib/projets/signature";
import { checkProjetAccess } from "@/lib/auth/session";

import { ButtonLink } from "@/components/ui/button";

// Aperçu du lien (WhatsApp, iMessage…) : l'annonce et son projet plutôt que le site en général.
export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const { data: a } = await createAdminClient()
    .from("annonces")
    .select("titre, projet_id, en_ligne")
    .eq("public_token", token)
    .maybeSingle<{ titre: string; projet_id: string; en_ligne: boolean | null }>();
  if (!a) return apercu({ titre: "Annonce introuvable — Booking Extras" });
  // Annonce masquée : rien ne doit filtrer, pas même le titre.
  if (a.en_ligne === false) return apercu({ titre: "Annonce bientôt en ligne — Booking Extras" });
  return apercuProjet(a.projet_id, { quoi: a.titre, description: "Annonce de casting : ouvre le lien pour voir les détails et candidater." });
}

export default async function PostulerPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const supabase = createAdminClient();

  const { data: annonce } = await supabase
    .from("annonces")
    .select("*, projets(nom, confidentiel, nom_code, annonce_photo_storage_path)")
    .eq("public_token", token)
    .single<AnnonceAvecProjet>();

  if (!annonce) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-semibold">Annonce introuvable</h1>
        <p className="text-text-muted">Ce lien n&apos;est plus valide.</p>
      </div>
    );
  }

  // Annonce masquée : les candidat·es ne voient rien (pas même le titre) ; l'équipe du projet voit un aperçu.
  const masquee = annonce.en_ligne === false;
  const apercuEquipe = masquee && (await checkProjetAccess(annonce.projet_id)) === null;
  if (masquee && !apercuEquipe) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-semibold">Annonce pas encore en ligne</h1>
        <p className="text-text-muted">
          Cette annonce est en préparation. Reviens un peu plus tard : le lien sera actif dès sa mise en ligne.
        </p>
      </div>
    );
  }

  const [moodboardPhotos, annonceDates, ownerNames] = await Promise.all([
    getAnnoncePhotos(supabase, annonce.id),
    getAnnonceDates(annonce.id),
    getProjetOwnerNames(supabase, [annonce.projet_id]),
  ]);
  const photoUrl = getAnnoncePhotoUrl(supabase, annonce.projets?.annonce_photo_storage_path);
  const datesLabel = formatAnnonceDatesLabel(annonceDates, annonce.date_recherchee);
  const chefNom = ownerNames.get(annonce.projet_id);
  const galerieAmbiance: GalleryPhoto[] = moodboardPhotos.map((p) => ({ src: p.url, alt: "Photo de l'annonce" }));

  let complet = false;
  if (annonce.limite_candidatures !== null) {
    const { count } = await supabase
      .from("candidatures")
      .select("id", { count: "exact", head: true })
      .eq("annonce_id", annonce.id);
    complet = (count ?? 0) >= annonce.limite_candidatures;
  }

  // Si le candidat est connecté (via son espace /compte), on pré-remplit
  // ses infos de contact — pas besoin de tout retaper à chaque candidature.
  const session = await getCurrentFigurant();
  let prefill: {
    prenom: string;
    nom: string;
    email: string;
    telephone: string | null;
    ville: string | null;
    adresse: string | null;
    code_postal: string | null;
    commune_naissance: string | null;
    date_naissance: string | null;
    lien_bande_demo: string | null;
    taille_cm: number | null;
    poids_kg: number | null;
    pointure: number | null;
    veste: string | null;
    pantalon: string | null;
    genre: string | null;
    pronom: string | null;
    email_myrole?: string | null;
    agent_nom?: string | null;
    agent_email?: string | null;
    agent_telephone?: string | null;
    agent_agence?: string | null;
    langues?: string[] | null;
    sports?: string[] | null;
    aptitudes?: string[] | null;
  } | undefined;
  // Photos du compte, proposées dans chaque emplacement (« Mes photos »).
  let mesPhotos: PhotoDuCompte[] = [];
  if (session) {
    const photos = (await getPhotosByFigurantId([session.id])).get(session.id) ?? [];
    mesPhotos = photos
      .filter((p): p is typeof p & { url: string } => !!p.url && p.type !== "casting")
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((p) => ({ id: p.id, type: p.type, url: p.url }));
  }
  if (session) {
    const [{ data: figurantComplet }, { data: lienBandeDemo }] = await Promise.all([
      supabase
        .from("figurants")
        .select(
          "prenom, nom, email, telephone, ville, adresse, code_postal, commune_naissance, date_naissance, taille_cm, poids_kg, pointure, veste, pantalon, genre, pronom, email_myrole, agent_nom, agent_email, agent_telephone, agent_agence, langues, sports, aptitudes"
        )
        .eq("id", session.id)
        .single(),
      supabase
        .from("figurant_liens")
        .select("url")
        .eq("figurant_id", session.id)
        .eq("label", LIEN_BANDE_DEMO)
        .maybeSingle(),
    ]);
    if (figurantComplet?.email) {
      prefill = {
        prenom: figurantComplet.prenom,
        nom: figurantComplet.nom,
        email: figurantComplet.email,
        telephone: figurantComplet.telephone,
        ville: figurantComplet.ville,
        adresse: figurantComplet.adresse,
        code_postal: figurantComplet.code_postal,
        commune_naissance: figurantComplet.commune_naissance,
        date_naissance: figurantComplet.date_naissance,
        lien_bande_demo: lienBandeDemo?.url ?? null,
        taille_cm: figurantComplet.taille_cm,
        poids_kg: figurantComplet.poids_kg,
        pointure: figurantComplet.pointure,
        veste: figurantComplet.veste,
        pantalon: figurantComplet.pantalon,
        genre: figurantComplet.genre,
        pronom: figurantComplet.pronom,
        email_myrole: figurantComplet.email_myrole,
        agent_nom: figurantComplet.agent_nom,
        agent_email: figurantComplet.agent_email,
        agent_telephone: figurantComplet.agent_telephone,
        agent_agence: figurantComplet.agent_agence,
        langues: figurantComplet.langues,
        sports: figurantComplet.sports,
        aptitudes: figurantComplet.aptitudes,
      };
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/" aria-label="Accueil Booking Extras" className="inline-block">
          <Logo iconSize={44} />
        </Link>
      </div>

      {apercuEquipe && (
        <div className="rounded-xl border-2 border-yellow/60 bg-yellow/10 px-4 py-3 text-sm">
          <p className="font-semibold">🙈 Aperçu équipe : annonce masquée</p>
          <p className="text-text-muted">
            Les candidat·es voient « pas encore en ligne » sur ce lien, et l&apos;envoi du formulaire est bloqué. Mets
            l&apos;annonce en ligne depuis{" "}
            <Link href={`/annonces/${annonce.id}`} className="font-medium text-coral hover:underline">
              sa page
            </Link>
            .
          </p>
        </div>
      )}

      <div>
        <div className="flex items-center gap-3">
          {photoUrl && (
            <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-ink-raised-2">
              <Image src={photoUrl} alt="" fill className="object-cover" />
            </div>
          )}
          <h1 className="text-2xl font-semibold">{annonce.titre}</h1>
          {annonce.statut === "fermée" && <Badge>Fermée</Badge>}
        </div>
        <p className="mt-1 text-text-muted">
          {projetNomPublic(annonce.projets)}
          {chefNom ? ` · ${chefNom}` : ""}
          {annonce.lieu ? ` · ${annonce.lieu}` : ""}
        </p>
        {datesLabel && (
          <p className="mt-0.5 text-sm text-text-muted">
            <span className="font-medium text-text">{intituleDatesAnnonce(annonceDates)} : </span>
            {datesLabel}
          </p>
        )}
        {annonce.types_cachet.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {annonce.types_cachet.map((t) => (
              <Badge key={t} tone="turquoise">
                {t}
              </Badge>
            ))}
          </div>
        )}
      </div>

      {annonce.description && (
        <Card>
          <p className="text-sm whitespace-pre-wrap">{annonce.description}</p>
        </Card>
      )}

      {moodboardPhotos.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {moodboardPhotos.map((p, i) => (
            <div key={p.id} className="relative aspect-square overflow-hidden rounded-xl bg-ink-raised-2">
              <ZoomableImage src={p.url} alt="Photo de l'annonce" sizes="(min-width: 640px) 33vw, 50vw" gallery={galerieAmbiance} index={i} />
            </div>
          ))}
        </div>
      )}

      {annonce.statut === "ouverte" && !complet ? (
        <PostulerForm
          publicToken={annonce.public_token}
          guardians={session ? await getGuardiansForVerifiedCandidate(session.id) : undefined}
          questions={await getAnnonceQuestions(annonce.id)}
          profils={await getAnnonceProfils(annonce.id)}
          dates={annonceDates}
          disposParCalendrier={annonce.dispos_par_calendrier}
          prefill={prefill}
          connecte={!!session}
          mesPhotos={mesPhotos}
          bandeDemoObligatoire={annonce.bande_demo_obligatoire}
          showAgent={annonce.types_cachet.includes("Rôle")}
          demandeMyrole={annonce.myrole_obligatoire || annonce.types_cachet.some((t) => ["Figurant", "Silhouette", "Silhouette parlante"].includes(t))}
          myroleObligatoire={annonce.myrole_obligatoire}
          demandeVehicule={annonce.demande_vehicule === true}
        />
      ) : (
        <Card>
          <p className="text-sm text-text-muted">
            {complet
              ? "Cette annonce a atteint son nombre maximum de candidatures."
              : "Cette annonce n'accepte plus de candidatures pour le moment."}
          </p>
        </Card>
      )}

      <ButtonLink variant="ghost" taille="petit" className="self-center" href={session ? "/compte" : "/compte/connexion"}>
        {session ? "Aller à mon espace (mes candidatures et les autres annonces) →" : "Voir toutes les annonces ouvertes / me connecter à mon espace →"}
      </ButtonLink>
    </div>
  );
}
