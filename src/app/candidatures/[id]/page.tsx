import { nomComplet } from "@/lib/noms";
import { AptitudesLecture } from "@/components/figurants/aptitudes-champs";
import { notFound } from "next/navigation";
import Image from "@/components/ui/image";
import { createAdminClient } from "@/lib/supabase/admin";
import { Card, Badge } from "@/components/ui/card";
import { AnchorButton, ButtonLink } from "@/components/ui/button";
import { BackLink } from "@/components/ui/back-link";
import { CandidatureRow } from "@/components/candidatures/candidature-row";
import { getPhotosByFigurantId, getPhotosParCandidature, getPortraitsByFigurantId, pickPortrait } from "@/lib/documents/data";
import { emojiProfil } from "@/lib/annonces/profils-types";
import { ZoomButton, type GalleryPhoto } from "@/components/ui/zoomable-image";
import { projetNomPublic } from "@/lib/projets/types";
import { formatDateShort, formatDateTime } from "@/lib/format-date";
import { computeAge } from "@/lib/documents/fields";
import type { Cachet } from "@/lib/candidatures/types";
import { getOngletsForAnnonce } from "@/lib/candidatures/onglets";
import { LIEN_BANDE_DEMO, LIEN_INSTAGRAM, type Figurant } from "@/lib/figurants/types";
import { requireProjetAccess } from "@/lib/auth/session";
import { findPossibleDuplicates } from "@/lib/figurants/duplicates";
import { DuplicateWarning } from "@/components/figurants/duplicate-warning";
import { SendEspacePersoButton } from "@/components/figurants/send-espace-perso-button";
import { aCreeSonCompte } from "@/lib/candidats/mot-de-passe";

type CandidatureDetail = {
  id: string;
  onglet_id: string | null;
  fonction_assignee: string | null;
  cachet_assigne: Cachet | null;
  message: string | null;
  created_at: string;
  figurants: Figurant | null;
  annonces: {
    id: string;
    titre: string;
    projet_id: string;
    projets: { nom: string; confidentiel: boolean; nom_code: string | null } | null;
  } | null;
};

export default async function CandidatureDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = createAdminClient();

  const { data: candidature } = await supabase
    .from("candidatures")
    .select(
      "id, onglet_id, fonction_assignee, cachet_assigne, message, created_at, figurants(*), annonces(id, titre, projet_id, demande_vehicule, projets(nom, confidentiel, nom_code))"
    )
    .eq("id", id)
    .single<CandidatureDetail>();

  if (!candidature || !candidature.figurants) notFound();
  await requireProjetAccess(candidature.annonces?.projet_id);

  const f = candidature.figurants;
  const { data: lienBooking } = await supabase
    .from("bookings")
    .select("id")
    .eq("candidature_id", candidature.id)
    .order("date", { ascending: false })
    .limit(1)
    .maybeSingle();
  const onglets = await getOngletsForAnnonce(candidature.annonces?.id);
  const ongletActuel = onglets.find((o) => o.id === candidature.onglet_id);

  // Photos envoyées ou reprises pour cette annonce ; candidatures d'avant :
  // photos du compte.
  const [photosResultat, { data: reponsesRaw }, { data: disposRaw }, { data: liens }] = await Promise.all([
    Promise.all([getPhotosParCandidature([id]), getPhotosByFigurantId([f.id])]).then(([parCandidature, parFigurant]) => ({
      data: parCandidature.get(id) ?? parFigurant.get(f.id) ?? [],
      propres: parCandidature.has(id),
    })),
    supabase
      .from("candidature_reponses")
      .select("reponse, precision_texte, annonce_questions(label)")
      .eq("candidature_id", id)
      .returns<{ reponse: boolean | null; precision_texte: string | null; annonce_questions: { label: string } | null }[]>(),
    supabase
      .from("candidature_disponibilites")
      .select("disponible, annonce_dates(date)")
      .eq("candidature_id", id)
      .returns<{ disponible: boolean; annonce_dates: { date: string } | null }[]>(),
    supabase.from("figurant_liens").select("label, url").eq("figurant_id", f.id),
  ]);

  const [duplicates, { data: profilsCoches }, { data: lienPartenaire }] = await Promise.all([
    findPossibleDuplicates(f.id),
    supabase
      .from("candidature_profils")
      .select("annonce_profils(nom, a_deux, ordre)")
      .eq("candidature_id", id)
      .returns<{ annonce_profils: { nom: string; a_deux: boolean; ordre: number } | null }[]>(),
    supabase
      .from("candidature_partenaires")
      .select("figurants(id, prenom, nom, email, telephone, date_naissance, genre, taille_cm)")
      .eq("candidature_id", id)
      .maybeSingle<{
        figurants: { id: string; prenom: string; nom: string; email: string | null; telephone: string | null; date_naissance: string | null; genre: string | null; taille_cm: number | null } | null;
      }>(),
  ]);
  const profils = (profilsCoches ?? [])
    .map((p) => p.annonce_profils)
    .filter((p): p is NonNullable<typeof p> => !!p)
    .sort((a, b) => a.ordre - b.ordre);
  const partenaire = lienPartenaire?.figurants ?? null;
  const portraitPartenaire = partenaire ? (await getPortraitsByFigurantId([partenaire.id])).get(partenaire.id) ?? null : null;

  // Candidature "Rôle" : le booking se fait sur sa propre fiche (plus de deuxième fiche comédien·ne sans compte ni
  // photos depuis le 07/12/2026) ; elle est cochée « aussi comédien·ne » à l'envoi en casting.
  const bookingFigurantId = f.id;

  const lienBandeDemo = (liens ?? []).find((l) => l.label === LIEN_BANDE_DEMO)?.url ?? null;
  const lienInstagram = (liens ?? []).find((l) => l.label === LIEN_INSTAGRAM)?.url ?? null;

  // Le véhicule (photo et mention) n'apparaît que si l'annonce le demande ; il reste sur la fiche du profil.
  const demandeVehicule = (candidature.annonces as { demande_vehicule?: boolean } | null)?.demande_vehicule === true;
  const photos = photosResultat.data.filter((p) => p.type !== "vehicule" || demandeVehicule);
  const photosPropres = photosResultat.propres;
  const portrait = pickPortrait(photos);
  const age = computeAge(f.date_naissance);

  const photosWithUrl = photos.filter((p) => p.url);
  const gallery: GalleryPhoto[] = photosWithUrl.map((p) => ({ src: p.url!, alt: p.type }));
  function galleryIndex(photoId: string) {
    return photosWithUrl.findIndex((p) => p.id === photoId);
  }

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <BackLink href="/candidatures" label="Candidatures" />

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-ink-raised-2">
            {portrait?.url && (
              <>
                <Image src={portrait.url} alt="" fill className="object-cover" />
                <ZoomButton src={portrait.url} gallery={gallery} index={galleryIndex(portrait.id)} />
              </>
            )}
          </div>
          <div className="min-w-0">
            <h1 className="break-words text-3xl font-semibold">
              {nomComplet(f)}
            </h1>
            <p className="mt-1 text-text-muted">
              {candidature.annonces?.titre} · {projetNomPublic(candidature.annonces?.projets)}
            </p>
            <p className="mt-1 text-xs text-text-muted">
              Dernière connexion : {f.last_seen_at ? formatDateTime(f.last_seen_at) : "Jamais connecté·e"}
            </p>
          </div>
        </div>
        <div className="flex flex-col items-end gap-2">
          <Badge tone={ongletActuel?.couleur === "danger" ? "danger" : ongletActuel?.couleur === "coral" ? "coral" : "default"}>
            {ongletActuel?.nom ?? "À trier"}
          </Badge>
          {lienBooking ? (
            <ButtonLink href={`/bookings/${lienBooking.id}`} variant="secondary">
              → Voir le booking
            </ButtonLink>
          ) : (
            <ButtonLink href={`/bookings/nouveau?figurant_id=${bookingFigurantId}&projet_id=${candidature.annonces?.projet_id ?? ""}`}>
              + Ajouter à un booking
            </ButtonLink>
          )}
          {candidature.annonces?.projet_id && (
            <SendEspacePersoButton
              figurantId={f.id}
              projetId={candidature.annonces.projet_id}
              email={f.email}
              aUnCompte={await aCreeSonCompte(f.id)}
            />
          )}
        </div>
      </div>

      <DuplicateWarning figurantId={f.id} figurantNom={nomComplet(f)} duplicates={duplicates} />

      <Card className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Rangement de la candidature</h2>
        <CandidatureRow
          id={candidature.id}
          annonceId={candidature.annonces?.id ?? ""}
          ongletId={candidature.onglet_id}
          onglets={onglets}
          fonctionAssignee={candidature.fonction_assignee}
          cachetAssigne={candidature.cachet_assigne}
          projetId={candidature.annonces?.projet_id}
          avecListe
        />
        <p className="text-xs text-text-muted">Reçue le {formatDateShort(candidature.created_at)}</p>
      </Card>

      {(profils.length > 0 || partenaire) && (
        <Card className="flex flex-col gap-3">
          {profils.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold">Postule pour :</span>
              {profils.map((p) => (
                <span key={p.nom} className="rounded-md border border-border-strong px-2 py-0.5 text-sm font-medium">
                  {emojiProfil(p)} {p.nom}
                </span>
              ))}
            </div>
          )}
          {partenaire && (
            <div className="flex items-center gap-3 rounded-lg border border-border bg-ink px-3 py-2">
              <div className="relative h-16 w-14 shrink-0 overflow-hidden rounded-md bg-ink-raised-2">
                {portraitPartenaire && <Image src={portraitPartenaire} alt="" fill className="object-cover" />}
              </div>
              <div className="min-w-0 text-sm">
                <p className="font-semibold">👫 En couple avec {nomComplet(partenaire)}</p>
                <p className="text-text-muted">
                  {[
                    computeAge(partenaire.date_naissance) !== null ? `${computeAge(partenaire.date_naissance)} ans` : null,
                    partenaire.genre,
                    partenaire.taille_cm ? `${partenaire.taille_cm} cm` : null,
                    partenaire.telephone,
                    partenaire.email,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <p className="text-xs text-text-muted">Envoyer cette candidature en booking envoie aussi le ou la partenaire.</p>
              </div>
              <ButtonLink href={`/figurants/${partenaire.id}`} variant="secondary" className="ml-auto shrink-0">
                Voir sa fiche
              </ButtonLink>
            </div>
          )}
        </Card>
      )}

      {candidature.message && (
        <Card className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">Message</h2>
          <p className="text-sm whitespace-pre-wrap">{candidature.message}</p>
        </Card>
      )}

      {(reponsesRaw ?? []).length > 0 && (
        <Card className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Questions</h2>
          <div className="flex flex-col gap-2 text-sm">
            {(reponsesRaw ?? []).map((r, i) => (
              <div key={i} className="flex items-center justify-between gap-3">
                <span className="text-text-muted">{r.annonce_questions?.label}</span>
                <span className="flex items-center gap-2 text-right">
                  {r.precision_texte && <span>{r.precision_texte}</span>}
                  {r.reponse !== null && <Badge tone={r.reponse ? "turquoise" : "default"}>{r.reponse ? "Oui" : "Non"}</Badge>}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}

      {(disposRaw ?? []).length > 0 && (
        <Card className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Disponibilités demandées</h2>
          <div className="flex flex-col gap-2 text-sm">
            {(disposRaw ?? []).map((d, i) => (
              <div key={i} className="flex items-center justify-between">
                <span className="text-text-muted">
                  {d.annonce_dates?.date ? formatDateShort(d.annonce_dates.date) : "—"}
                </span>
                <Badge tone={d.disponible ? "turquoise" : "danger"}>
                  {d.disponible ? "Disponible" : "Pas disponible"}
                </Badge>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Contact</h2>
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <span className="text-text-muted">Email : </span>
            {f.email ?? "—"}
          </div>
          <div>
            <span className="text-text-muted">Téléphone : </span>
            {f.telephone ?? "—"}
          </div>
          <div>
            <span className="text-text-muted">Ville : </span>
            {f.ville ?? "—"}
          </div>
          <div>
            <span className="text-text-muted">Âge : </span>
            {age !== null ? `${age} ans` : "—"}
          </div>
          <div>
            <span className="text-text-muted">Bande démo : </span>
            {lienBandeDemo ? (
              <a href={lienBandeDemo} target="_blank" rel="noreferrer" className="text-coral hover:underline">
                Voir le lien
              </a>
            ) : (
              "—"
            )}
          </div>
          <div>
            <span className="text-text-muted">Instagram : </span>
            {lienInstagram ? (
              <a href={lienInstagram} target="_blank" rel="noreferrer" className="text-coral hover:underline">
                Voir le lien
              </a>
            ) : (
              "—"
            )}
          </div>
          {demandeVehicule && (
          <div>
            <span className="text-text-muted">Véhicule : </span>
            {f.a_vehicule === null ? (
              "Non renseigné"
            ) : f.a_vehicule ? (
              <>
                <Badge tone="turquoise">Oui</Badge>{" "}
                {[f.vehicule_voiture && "Voiture", f.vehicule_velo && "Vélo", f.vehicule_moto && "Moto", f.vehicule_scooter && "Scooter"]
                  .filter(Boolean)
                  .join(", ")}
                {f.vehicule_marque ? ` (${f.vehicule_marque})` : ""}
              </>
            ) : (
              <Badge>Non</Badge>
            )}
          </div>
          )}
        </div>
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Mensurations</h2>
        <div className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
          <div>
            <span className="text-text-muted">Hauteur : </span>
            {f.taille_cm ? `${f.taille_cm} cm` : "—"}
          </div>
          <div>
            <span className="text-text-muted">Poids : </span>
            {f.poids_kg ? `${f.poids_kg} kg` : "—"}
          </div>
          <div>
            <span className="text-text-muted">Pointure : </span>
            {f.pointure ?? "—"}
          </div>
          <div>
            <span className="text-text-muted">Yeux : </span>
            {f.couleur_yeux ?? "—"}
          </div>
          <div>
            <span className="text-text-muted">Cheveux : </span>
            {f.couleur_cheveux ?? "—"}
          </div>
        </div>
      </Card>

      {(f.langues?.length || f.sports?.length || f.aptitudes?.length) ? (
        <Card className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Langues, sports et aptitudes</h2>
          <AptitudesLecture figurant={f} />
        </Card>
      ) : null}

      {photos.length > 0 && (
        <Card className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">{photosPropres ? "Photos pour cette annonce" : "Photos du compte"}</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {photos.map((p) => (
              <div key={p.id} className="relative aspect-square overflow-hidden rounded-lg bg-ink-raised-2">
                {p.url && (
                  <>
                    <Image src={p.url} alt={p.type} fill className="object-cover" />
                    <ZoomButton src={p.url} alt={p.type} gallery={gallery} index={galleryIndex(p.id)} />
                  </>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}

      <AnchorButton variant="ghost" taille="petit" className="self-start" href={`/figurants/${f.id}`}>
        Voir la fiche complète du profil →
      </AnchorButton>
    </div>
  );
}
