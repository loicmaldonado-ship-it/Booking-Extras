import { nomComplet } from "@/lib/noms";
import { AjouterContactsMac } from "@/components/contacts/ajouter-contacts-mac";
import { EnvoyerEnCasting } from "@/components/figurants/envoyer-en-casting";
import { AptitudesLecture } from "@/components/figurants/aptitudes-champs";
import { notFound } from "next/navigation";
import { comedienPoolIdFor, estComedienDeLEquipe } from "@/lib/figurants/comedien-privacy";
import { headers } from "next/headers";
import Link from "next/link";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCachedSignedUrls } from "@/lib/supabase/signed-urls";
import { Card, Badge } from "@/components/ui/card";
import { AnchorButton, ButtonLink } from "@/components/ui/button";
import { CopyLink } from "@/components/annonces/copy-link";
import { AvailabilityCalendar } from "@/components/figurants/availability-calendar";
import { PhotoDropzones } from "@/components/figurants/photo-dropzones";
import { ZoomableImage } from "@/components/ui/zoomable-image";
import { galleryIndexOfUrl, toGalleryPhotos } from "@/lib/figurants/photo-labels";
import { computeAge } from "@/lib/documents/fields";
import { BackLink } from "@/components/ui/back-link";
import { MessageriePanel } from "@/components/figurants/messagerie-panel";
import { FigurantAgentPanel } from "@/components/figurants/figurant-agent-panel";
import { CopyEmailButton } from "@/components/figurants/copy-email-button";
import { AccesCompteToggle } from "@/components/figurants/acces-compte-toggle";
import { SendEspacePersoButton } from "@/components/figurants/send-espace-perso-button";
import { aCreeSonCompte } from "@/lib/candidats/mot-de-passe";
import { getCurrentProjetId } from "@/lib/projet-context";
import { AddDatesPanel } from "@/components/figurants/add-dates-panel";
import { smsConversationHref } from "@/lib/bookings/covoiturage-messages";
import type { Figurant, FigurantLien, FigurantPhoto } from "@/lib/figurants/types";
import type { FigurantMessage } from "@/lib/candidats/types";
import { DeleteLienButton } from "@/components/figurants/delete-lien-button";
import { DeleteFigurantConfirm } from "@/components/figurants/delete-figurant-confirm";
import { formatDateShort, formatDateTime } from "@/lib/format-date";
import { getCurrentProfile, getAccessibleProjetIds, idsOrNone } from "@/lib/auth/session";
import { aAccesComplet } from "@/lib/auth/owner";
import { voisinsDeFiche } from "@/lib/figurants/voisins";
import { lireContexteListe, queryListe, type ParamsListe } from "@/lib/figurants/contexte-liste";
import { FicheNavigation } from "@/components/figurants/fiche-navigation";

type FigurantBookingRow = {
  id: string;
  date: string;
  heure_convocation: string | null;
  fonction: string | null;
  cachet: string | null;
  statut: string;
  projet_id: string;
  projets: { nom: string; confidentiel: boolean; nom_code: string | null } | null;
};

export default async function FigurantDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<ParamsListe>;
}) {
  const { id } = await params;
  const paramsListe = await searchParams;
  const profile = await getCurrentProfile();
  if (!profile) notFound();
  const accessibleIds = await getAccessibleProjetIds(profile);
  const supabase = createAdminClient();
  const currentProjetId = await getCurrentProjetId();

  const { data: figurant } = await (await createServerSupabaseClient())
    .from("figurants")
    .select("*")
    .eq("id", id)
    .single<Figurant>();

  if (!figurant) notFound();

  const { data: photosRaw } = await (await createServerSupabaseClient())
    .from("figurant_photos")
    .select("*")
    .eq("figurant_id", id)
    .returns<FigurantPhoto[]>();

  const { data: liens } = await supabase
    .from("figurant_liens")
    .select("*")
    .eq("figurant_id", id)
    .returns<FigurantLien[]>();

  let bookingsQuery = supabase
    .from("bookings")
    .select("id, date, heure_convocation, fonction, cachet, statut, projet_id, projets(nom, confidentiel, nom_code)")
    .eq("figurant_id", id)
    .order("date", { ascending: true });
  if (accessibleIds !== null) bookingsQuery = bookingsQuery.in("projet_id", idsOrNone(accessibleIds));
  const { data: bookings } = await bookingsQuery.returns<FigurantBookingRow[]>();

  const { data: indispos } = await supabase
    .from("figurant_indisponibilites")
    .select("date")
    .eq("figurant_id", id);


  // La fiche figurant est partagée entre cheffes, mais la messagerie interne
  // ne doit montrer que les fils rattachés à un projet accessible à cette
  // cheffe (ou sans projet identifiable) — sinon on lit les échanges privés
  // d'une autre équipe sur ce même profil partagé.
  let messagesQuery = supabase
    .from("figurant_messages")
    .select("*, auteur:profiles!figurant_messages_envoye_par_fkey(prenom, nom)")
    .eq("figurant_id", id)
    .order("created_at", { ascending: false });
  if (accessibleIds !== null) {
    messagesQuery = messagesQuery.or(`projet_id.is.null,projet_id.in.(${idsOrNone(accessibleIds).join(",")})`);
  }
  const { data: messages } = await messagesQuery.returns<FigurantMessage[]>();

  let costumesQuery = supabase
    .from("essayages")
    .select("id, numero_costume, projets(nom)")
    .eq("figurant_id", id)
    .not("numero_costume", "is", null);
  if (accessibleIds !== null) costumesQuery = costumesQuery.in("projet_id", idsOrNone(accessibleIds));
  const { data: costumes } = await costumesQuery.returns<{ id: string; numero_costume: string; projets: { nom: string } | null }[]>();

  const requestHeaders = await headers();
  const host = requestHeaders.get("host");
  const protocol = host?.startsWith("localhost") || host?.startsWith("127.0.0.1") ? "http" : "https";
  const disponibiliteUrl = `${protocol}://${host}/disponibilites/${figurant.token_disponibilite}`;

  let projetsQuery = supabase.from("projets").select("id, nom").order("nom");
  if (accessibleIds !== null) projetsQuery = projetsQuery.in("id", idsOrNone(accessibleIds));
  const { data: projets } = await projetsQuery;

  const photoPaths = Array.from(new Set((photosRaw ?? []).map((p) => p.storage_path))).sort();
  const signedPhotoUrls = await getCachedSignedUrls("figurant-photos", photoPaths);
  const urlByPhotoPath = new Map(signedPhotoUrls.map((s) => [s.path, s.signedUrl ?? null]));
  const photos = (photosRaw ?? []).map((p) => ({ ...p, url: urlByPhotoPath.get(p.storage_path) ?? undefined }));


  // En-tête de la fiche : portrait en premier, au-dessus du nom, et âge à côté du nom.
  const galerie = toGalleryPhotos(photos.map((p) => ({ url: p.url ?? null, type: p.type })));
  const portrait = photos.find((p) => p.type === "portrait" && p.url) ?? null;
  const age = computeAge(figurant.date_naissance);

  // Rattache chaque message au projet de son booking (quand il en a un), et
  // prépare un résumé des dates confirmées par projet — affichés ensemble
  // dans la messagerie interne pour donner le contexte sans quitter la page.
  const bookingById = new Map((bookings ?? []).map((b) => [b.id, b]));
  const messagesEnriched = (messages ?? []).map((m) => {
    const booking = m.booking_id ? bookingById.get(m.booking_id) : undefined;
    const auteur = (m as unknown as { auteur: { prenom: string | null; nom: string | null } | null }).auteur;
    return {
      ...m,
      auteur: auteur ? nomComplet(auteur) : null,
      projetId: booking?.projet_id ?? null,
      projetLabel: booking ? (booking.projets?.nom_code || booking.projets?.nom || null) : null,
    };
  });

  const confirmedByProjet = new Map<string, { label: string; lignes: string[] }>();
  for (const b of bookings ?? []) {
    if (b.statut !== "confirmé") continue;
    const label = b.projets?.nom_code || b.projets?.nom || "Projet";
    const entry = confirmedByProjet.get(b.projet_id) ?? { label, lignes: [] };
    entry.lignes.push(
      `${label} - ${formatDateShort(b.date)} Confirmé - ${b.fonction ?? "Fonction non renseignée"} - Cachet ${b.cachet ?? "non renseigné"}`
    );
    confirmedByProjet.set(b.projet_id, entry);
  }

  // Fiche ouverte depuis la liste (liste=1) : fiches voisines dans la même liste filtrée, et retour à la bonne page.
  const depuisListe = paramsListe.liste === "1";
  const voisins = depuisListe ? await voisinsDeFiche(supabase, profile, paramsListe, id) : null;
  const contexteListe = lireContexteListe(paramsListe);
  const filtresListe = queryListe(contexteListe.filters, contexteListe.typeRecherche);
  const vueListe = ["liste", "carte"].includes(contexteListe.vue ?? "") ? contexteListe.vue! : null;
  const ficheHref = (autreId: string | null) => {
    if (!autreId) return null;
    const sp = new URLSearchParams(filtresListe);
    if (vueListe) sp.set("vue", vueListe);
    sp.set("liste", "1");
    return `/figurants/${autreId}?${sp.toString()}`;
  };
  const retourHref = (() => {
    if (!depuisListe) return "/figurants";
    const sp = new URLSearchParams(filtresListe);
    if (vueListe) sp.set("vue", vueListe);
    if (voisins && voisins.page > 1 && vueListe !== "carte") sp.set("page", String(voisins.page));
    const qs = sp.toString();
    return `/figurants${qs ? `?${qs}` : ""}`;
  })();

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BackLink href={retourHref} label={depuisListe && filtresListe ? "Retour à la liste filtrée" : "Base Profils"} />
        {voisins && voisins.total > 1 && (
          <FicheNavigation
            precedentHref={ficheHref(voisins.precedent)}
            suivantHref={ficheHref(voisins.suivant)}
            position={voisins.position}
            total={voisins.total}
          />
        )}
      </div>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-3">
          {portrait?.url && (
            <div className="relative h-44 w-36 overflow-hidden rounded-2xl bg-ink-raised-2">
              <ZoomableImage
                src={portrait.url}
                alt="Portrait"
                sizes="144px"
                gallery={galerie}
                index={galleryIndexOfUrl(galerie, portrait.url)}
              />
            </div>
          )}
          <h1 className="flex flex-wrap items-center gap-x-2 gap-y-1 text-3xl font-semibold">
            {figurant.civilite ? `${figurant.civilite} ` : ""}
            {nomComplet(figurant)}
            {age !== null && age >= 0 && age <= 120 && <span className="text-xl font-normal text-text-muted">· {age} ans</span>}
            {figurant.est_comedien && <Badge tone="coral">Comédien·ne</Badge>}
            {/* Figurant·e que l'équipe caste aussi comme comédien·ne : les deux (07/12/2026). Seule cette équipe le voit. */}
            {(estComedienDeLEquipe(figurant, comedienPoolIdFor(profile)) || (profile.isOwner && !figurant.est_comedien && (figurant.equipes_comedien ?? []).length > 0)) && (
              <>
                <Badge>Figurant·e</Badge>
                <Badge tone="coral">Comédien·ne</Badge>
              </>
            )}
          </h1>
          <p className="mt-1 text-text-muted">
            {figurant.ville ?? "Ville non renseignée"}
            {figurant.pronom ? ` · ${figurant.pronom}` : ""}
            {figurant.genre ? ` · ${figurant.genre}` : ""}
            {figurant.tranche_age ? ` · ${figurant.tranche_age}` : ""}
          </p>
        </div>
        <div className="flex max-w-xl flex-wrap items-start gap-3 sm:justify-end">
          <ButtonLink href={`/bookings/nouveau?figurant_id=${id}`}>+ Ajouter à un booking</ButtonLink>
          <EnvoyerEnCasting figurantId={id} nom={nomComplet(figurant)} />
          <AjouterContactsMac demande={{ type: "profils", figurantIds: [id] }} />
          <AddDatesPanel figurantId={id} projets={projets ?? []} />
          <ButtonLink href={`/figurants/${id}/fiche`} variant="secondary">
            Fiche mensuration
          </ButtonLink>
          <ButtonLink href={`/figurants/${id}/modifier`} variant="secondary">
            Modifier
          </ButtonLink>
          {profile?.isOwner && <DeleteFigurantConfirm id={id} label={`${figurant.prenom} ${figurant.nom}`} />}
        </div>
      </div>

      <Card className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Contact</h2>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <AccesCompteToggle
            figurantId={figurant.id}
            actif={figurant.acces_compte}
            projetId={currentProjetId}
            peutRevoquer={aAccesComplet(profile)}
          />
          {figurant.acces_compte && currentProjetId && (
            <SendEspacePersoButton
              figurantId={figurant.id}
              projetId={currentProjetId}
              email={figurant.email}
              aUnCompte={await aCreeSonCompte(figurant.id)}
            />
          )}
        </div>
        {(figurant.est_comedien || figurant.agent_nom || figurant.agent_email || figurant.agent_telephone) && (
          <FigurantAgentPanel
            figurantId={figurant.id}
            agentNom={figurant.agent_nom}
            agentEmail={figurant.agent_email}
            agentTelephone={figurant.agent_telephone}
            agentAgence={figurant.agent_agence}
          />
        )}
        <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-text-muted">Email : </span>
            <span className="break-all">{figurant.email ?? "—"}</span>
            {figurant.email && <CopyEmailButton email={figurant.email} />}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-text-muted">Téléphone : </span>
            {figurant.telephone ?? "—"}
            {figurant.telephone && (
              <AnchorButton variant="ghost" taille="petit" href={smsConversationHref(figurant.telephone)}>
                Ouvrir la conversation ↗
              </AnchorButton>
            )}
          </div>
          <div>
            <span className="text-text-muted">Date de naissance : </span>
            {figurant.date_naissance ? formatDateShort(figurant.date_naissance) : "—"}
          </div>
          <div>
            <span className="text-text-muted">Commune de naissance : </span>
            {figurant.commune_naissance ?? "—"}
          </div>
          <div>
            <span className="text-text-muted">Adresse : </span>
            {/* Adresse complète : rue, puis code postal et ville (demande de Loïc, 06/12/2026 : ils n'apparaissaient pas). */}
            {[figurant.adresse, [figurant.code_postal, figurant.ville].filter(Boolean).join(" ")].filter(Boolean).join(", ") || "—"}
          </div>
          <div>
            <span className="text-text-muted">Mail utilisé dans Myrole : </span>
            {figurant.email_myrole ? (
              <span className="break-all">{figurant.email_myrole}</span>
            ) : figurant.compte_myrole ? (
              <Badge tone="turquoise">Compte créé (mail non renseigné)</Badge>
            ) : (
              "—"
            )}
          </div>
          <div>
            <span className="text-text-muted">Dernière connexion : </span>
            {figurant.last_seen_at ? formatDateTime(figurant.last_seen_at) : "Jamais connecté·e"}
          </div>
          <div>
            <span className="text-text-muted">Véhicule : </span>
            {figurant.a_vehicule === null ? (
              "Non renseigné"
            ) : figurant.a_vehicule ? (
              <>
                <Badge tone="turquoise">Oui</Badge>{" "}
                {[
                  figurant.vehicule_voiture && "Voiture",
                  figurant.vehicule_velo && "Vélo",
                  figurant.vehicule_moto && "Moto",
                  figurant.vehicule_scooter && "Scooter",
                ]
                  .filter(Boolean)
                  .join(", ")}
                {figurant.vehicule_marque ? ` (${figurant.vehicule_marque})` : ""}
              </>
            ) : (
              <Badge>Non</Badge>
            )}
          </div>
        </div>
        {figurant.logement_france && (
          <div className="text-sm">
            <span className="text-text-muted">Peut loger en France : </span>
            {figurant.logement_france}
          </div>
        )}
        {costumes && costumes.length > 0 && (
          <div className="text-sm">
            <span className="text-text-muted">Numéro(s) de costume : </span>
            {costumes.map((c, i) => (
              <span key={c.id}>
                {i > 0 && ", "}
                <Badge tone="coral">{c.numero_costume}</Badge>
                {c.projets?.nom ? ` (${c.projets.nom})` : ""}
              </span>
            ))}
          </div>
        )}
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Photos</h2>
        <PhotoDropzones figurantId={id} photos={photos} />
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Messagerie interne</h2>
        <p className="text-sm text-text-muted">
          Message direct dans l&apos;espace du·de la figurant·e, sans passer par email ou SMS. Il·elle doit se connecter
          sur son compte pour le lire.
        </p>
        <MessageriePanel
          figurantId={id}
          figurantEmail={figurant.email}
          figurantPrenom={figurant.prenom}
          messages={messagesEnriched}
          confirmedByProjet={Array.from(confirmedByProjet.entries()).map(([projetId, v]) => ({ projetId, ...v }))}
        />
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Disponibilités</h2>
        <p className="text-sm text-text-muted">
          Envoie ce lien au·à la figurant·e pour qu&apos;il·elle déclare lui-même ses jours indisponibles.
        </p>
        <CopyLink url={disponibiliteUrl} />
        <AvailabilityCalendar
          token={figurant.token_disponibilite}
          initialDates={(indispos ?? []).map((i) => i.date)}
          readOnly
        />
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Mensurations</h2>
        <div className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
          <div><span className="text-text-muted">Hauteur : </span>{figurant.taille_cm ? `${figurant.taille_cm} cm` : "—"}</div>
          <div><span className="text-text-muted">Poids : </span>{figurant.poids_kg ? `${figurant.poids_kg} kg` : "—"}</div>
          <div><span className="text-text-muted">Veste : </span>{figurant.veste ?? "—"}</div>
          <div><span className="text-text-muted">Pantalon : </span>{figurant.pantalon ?? "—"}</div>
          <div><span className="text-text-muted">Tour de tête : </span>{figurant.tour_tete_cm ? `${figurant.tour_tete_cm} cm` : "—"}</div>
          <div><span className="text-text-muted">Tour de cou : </span>{figurant.tour_cou_cm ? `${figurant.tour_cou_cm} cm` : "—"}</div>
          <div><span className="text-text-muted">Tour de poitrine : </span>{figurant.tour_poitrine_cm ? `${figurant.tour_poitrine_cm} cm` : "—"}</div>
          <div><span className="text-text-muted">Tour de taille : </span>{figurant.tour_taille_cm ? `${figurant.tour_taille_cm} cm` : "—"}</div>
          <div><span className="text-text-muted">Tour de hanches : </span>{figurant.tour_hanches_cm ? `${figurant.tour_hanches_cm} cm` : "—"}</div>
          <div><span className="text-text-muted">Jambes ext. : </span>{figurant.jambes_ext_cm ? `${figurant.jambes_ext_cm} cm` : "—"}</div>
          <div><span className="text-text-muted">Jambes int. : </span>{figurant.jambes_int_cm ? `${figurant.jambes_int_cm} cm` : "—"}</div>
          <div><span className="text-text-muted">Pointure : </span>{figurant.pointure ?? "—"}</div>
          <div><span className="text-text-muted">Gant : </span>{figurant.gant ?? "—"}</div>
          <div><span className="text-text-muted">Carrure : </span>{figurant.carrure_cm ? `${figurant.carrure_cm} cm` : "—"}</div>
          <div><span className="text-text-muted">Yeux : </span>{figurant.couleur_yeux ?? "—"}</div>
          <div><span className="text-text-muted">Cheveux : </span>{figurant.couleur_cheveux ?? "—"}</div>
        </div>
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Langues, sports et aptitudes</h2>
        {figurant.langues?.length || figurant.sports?.length || figurant.aptitudes?.length ? (
          <AptitudesLecture figurant={figurant} />
        ) : (
          <p className="text-sm text-text-muted">Rien d&apos;indiqué. À compléter avec « Modifier ».</p>
        )}
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Journées ({(bookings ?? []).length})</h2>
        {(bookings ?? []).length === 0 ? (
          <p className="text-sm text-text-muted">Aucun booking pour l&apos;instant.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {(bookings ?? []).map((b) => (
              <li key={b.id} className="flex items-center justify-between text-sm">
                <Link
                  href={`/bookings/documents?projet_id=${b.projet_id}&date=${b.date}`}
                  className="hover:text-coral"
                >
                  {formatDateShort(b.date)}
                  {b.heure_convocation ? ` · ${b.heure_convocation}` : ""} —{" "}
                  {b.projets?.nom}
                  {b.fonction ? ` · ${b.fonction}` : ""}
                </Link>
                <Badge tone={b.statut === "confirmé" ? "turquoise" : "default"}>{b.statut}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Liens</h2>
        {(liens ?? []).length === 0 ? (
          <p className="text-sm text-text-muted">Aucun lien pour l&apos;instant.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {(liens ?? []).map((l) => (
              <li key={l.id} className="flex items-center justify-between text-sm">
                <a href={l.url} target="_blank" rel="noreferrer" className="hover:text-coral">
                  {l.label} — {l.url}
                </a>
                <DeleteLienButton lienId={l.id} figurantId={id} />
              </li>
            ))}
          </ul>
        )}
      </Card>

      {(figurant.tags.length > 0 || figurant.notes_internes) && (
        <Card className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Suivi interne</h2>
          {figurant.tags.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {figurant.tags.map((t) => (
                <Badge key={t} tone="yellow">
                  {t}
                </Badge>
              ))}
            </div>
          )}
          {figurant.notes_internes && (
            <p className="text-sm text-text-muted whitespace-pre-wrap">
              {figurant.notes_internes}
            </p>
          )}
        </Card>
      )}
    </div>
  );
}
