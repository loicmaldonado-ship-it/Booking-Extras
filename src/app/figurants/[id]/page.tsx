import { PhotoArrivee } from "@/components/ui/photo-arrivee";
import { libelleMiseAJour } from "@/lib/figurants/mise-a-jour-regles";
import { TitreOnglet } from "@/components/titre-onglet";
import { formatPrenom, nomComplet } from "@/lib/noms";
import { AjouterContactsMac } from "@/components/contacts/ajouter-contacts-mac";
import { EnvoyerEnCasting } from "@/components/figurants/envoyer-en-casting";
import { AptitudesLecture } from "@/components/figurants/aptitudes-champs";
import { notFound } from "next/navigation";
import { comedienPoolIdFor, estComedienDeLEquipe, sansLienDeRole, sansPartieRole, voitPartieRole } from "@/lib/figurants/comedien-privacy";
import { headers } from "next/headers";
import Link from "@/components/ui/lien";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCachedSignedUrls } from "@/lib/supabase/signed-urls";
import { Badge } from "@/components/ui/card";
import { cn } from "@/lib/cn";
import { AnchorButton, ButtonLink } from "@/components/ui/button";
import { CopyLink } from "@/components/annonces/copy-link";
import { AvailabilityCalendar } from "@/components/figurants/availability-calendar";
import { PhotoDropzones } from "@/components/figurants/photo-dropzones";
import { ZoomableImage } from "@/components/ui/zoomable-image";
import { galleryIndexOfUrl, toGalleryPhotos } from "@/lib/figurants/photo-labels";
import { computeAge } from "@/lib/documents/fields";
import { alerteFiche, phraseDossier } from "@/lib/minors/seize-ans-regles";
import { demandeRecente, photosAnciennes, phrasePhotos, type EtatPhotos } from "@/lib/figurants/photos-fraicheur-regles";
import { DemanderPhotos } from "@/components/figurants/demander-photos";
import { ageOnDate, todayInParis } from "@/lib/minors/model";
import { dossiersDuProfil } from "@/lib/minors/etat-dossiers";
import { hasSectionAccess } from "@/lib/auth/sections";
import { BackLink } from "@/components/ui/back-link";
import { MessageriePanel } from "@/components/figurants/messagerie-panel";
import { FigurantAgentPanel } from "@/components/figurants/figurant-agent-panel";
import { ContactReserve } from "@/components/figurants/contact-reserve";
import { avecContactReserve, contactsReserves, voitProfilsSensibles } from "@/lib/figurants/sensibles";
import { MailRevenuAlerte } from "@/components/figurants/mail-revenu-alerte";
import { lireMailsRevenus, mailRevenuDe } from "@/lib/email/mails-revenus";
import { phraseMailRevenu } from "@/lib/email/mail-revenu-regles";
import { CopyEmailButton } from "@/components/figurants/copy-email-button";
import { AccesCompteToggle } from "@/components/figurants/acces-compte-toggle";
import { SendEspacePersoButton } from "@/components/figurants/send-espace-perso-button";
import { InviterCompteButton } from "@/components/figurants/inviter-compte-button";
import { aCreeSonCompte } from "@/lib/candidats/mot-de-passe";
import { getCurrentProjetId } from "@/lib/projet-context";
import { AddDatesPanel } from "@/components/figurants/add-dates-panel";
import { smsConversationHref } from "@/lib/bookings/covoiturage-messages";
import type { Figurant, FigurantLien, FigurantPhoto } from "@/lib/figurants/types";
import type { FigurantMessage } from "@/lib/candidats/types";
import { DeleteLienButton } from "@/components/figurants/delete-lien-button";
import { DeleteFigurantConfirm } from "@/components/figurants/delete-figurant-confirm";
import { aujourdhuiIsoParis, formatDateShort, formatDateTime } from "@/lib/format-date";
import { getCurrentProfile, getAccessibleProjetIds, idsOrNone } from "@/lib/auth/session";
import { aAccesComplet } from "@/lib/auth/owner";
import { voisinsDeFiche } from "@/lib/figurants/voisins";
import { lireContexteListe, queryListe, type ParamsListe } from "@/lib/figurants/contexte-liste";
import { FicheNavigation } from "@/components/figurants/fiche-navigation";
import { parcoursDuProfil } from "@/lib/figurants/parcours";
import { ParcoursProfil } from "@/components/figurants/parcours-profil";
import { ListesDuProfil } from "@/components/figurants/listes-profils";
import { listesDuProfil, listesEquipe } from "@/lib/figurants/listes";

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

  const { data: ficheLue } = await (await createServerSupabaseClient())
    .from("figurants")
    .select("*")
    .eq("id", id)
    .single<Figurant>();

  if (!ficheLue) notFound();
  // Castée dans un rôle par une autre équipe : la fiche reste visible, sans son agent (10/12/2026).
  const ficheRole = voitPartieRole(ficheLue, profile) ? ficheLue : sansPartieRole(ficheLue);
  // Profil sensible : le contact n'est pas sur la fiche. Les comptes désignés le retrouvent à sa place habituelle ;
  // pour les autres, la fiche n'a simplement pas de contact (10/12/2026).
  const voitSensibles = await voitProfilsSensibles();
  const figurant =
    ficheRole.sensible && voitSensibles ? avecContactReserve(ficheRole, (await contactsReserves([id])).get(id)) : ficheRole;

  const { data: photosRaw } = await (await createServerSupabaseClient())
    .from("figurant_photos")
    .select("*")
    .eq("figurant_id", id)
    .returns<FigurantPhoto[]>();

  const { data: liensLus } = await supabase
    .from("figurant_liens")
    .select("*")
    .eq("figurant_id", id)
    .returns<FigurantLien[]>();
  // Le lien vers la page d'agence suit l'agent : caché aux équipes qui ne voient pas la partie « rôle ».
  const liens = sansLienDeRole(liensLus ?? [], voitPartieRole(ficheLue, profile));

  let bookingsQuery = supabase
    .from("bookings")
    .select("id, date, heure_convocation, fonction, cachet, statut, projet_id, projets(nom, confidentiel, nom_code)")
    .eq("figurant_id", id)
    .order("date", { ascending: true });
  if (accessibleIds !== null) bookingsQuery = bookingsQuery.in("projet_id", idsOrNone(accessibleIds));
  const { data: bookings } = await bookingsQuery.returns<FigurantBookingRow[]>();

  // Indisponibilités et état des photos (de quand date la dernière, demande en cours) : lus ensemble.
  const [{ data: indispos }, { data: etatPhotos }] = await Promise.all([
    supabase.from("figurant_indisponibilites").select("date").eq("figurant_id", id),
    supabase
      .from("figurant_photos_etat")
      .select("photos_maj_le, photos_demandees_le, refaites")
      .eq("figurant_id", id)
      .maybeSingle<EtatPhotos>(),
  ]);

  // Mineur·e : où en sont ses dossiers (DRIEETS avant 16 ans), projet par projet. Rien n'est lu pour les majeur·es.
  const jourParis = todayInParis();
  const estMineur = (ageOnDate(figurant.date_naissance, jourParis) ?? 18) < 18;
  const dossiersMineur = estMineur ? await dossiersDuProfil(id, accessibleIds) : [];
  const voitMineurs = hasSectionAccess(profile, "/mineurs");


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
  // « ⚠️ Mail revenu » : l'adresse de la fiche (ou de l'agent) ne marche pas.
  const mailRevenu = mailRevenuDe(await lireMailsRevenus([figurant.email, figurant.agent_email]), figurant);
  const { data: costumes } = await costumesQuery.returns<{ id: string; numero_costume: string; projets: { nom: string } | null }[]>();

  // « 🗂️ Parcours » : ce que le profil a fait chez nous et qui de l'équipe a fait quoi, dans les projets accessibles.
  // « ⭐ Listes » : les listes de l'équipe et celles où ce profil est rangé — lues en même temps que le Parcours.
  const listesDemandees = (async () => {
    const listes = await listesEquipe(profile);
    return { listes, dedans: await listesDuProfil(id, listes) };
  })();
  const parcours = await parcoursDuProfil(
    id,
    accessibleIds,
    (messages ?? []).map((m) => {
      const auteur = (m as unknown as { auteur: { prenom: string | null; nom: string | null } | null }).auteur;
      return {
        projet_id: m.projet_id ?? null,
        booking_id: m.booking_id ?? null,
        created_at: m.created_at,
        sender: m.sender,
        categorie: m.categorie ?? null,
        auteur: auteur && (auteur.prenom || auteur.nom) ? nomComplet({ prenom: auteur.prenom ?? "", nom: auteur.nom ?? "" }) : null,
      };
    })
  );
  const listesFiche = await listesDemandees;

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

  const aUnCompte = await aCreeSonCompte(figurant.id);
  // « ✉️ Inviter à créer son compte » (22/12/2026) : fiche sans compte, avec un email, hors fiches « Rôle ».
  const peutInviter = !aUnCompte && !figurant.est_comedien && !!ficheRole.email;
  const dejaInvite = (messages ?? []).some((m) => m.corps === "Invitation à créer son compte envoyée.");
  const vientDEtreCreee = paramsListe.cree === "1";
  const equipeComedien =
    estComedienDeLEquipe(figurant, comedienPoolIdFor(profile)) ||
    (profile.isOwner && !figurant.est_comedien && (figurant.equipes_comedien ?? []).length > 0);
  const cm = (v: number | null | undefined) => (v ? `${v} cm` : null);
  // Les quatre repères qu'on cherche en premier sur un profil.
  const reperes: [string, string | null][] = [
    ["Taille", cm(figurant.taille_cm)],
    ["Poids", figurant.poids_kg ? `${figurant.poids_kg} kg` : null],
    ["Yeux", figurant.couleur_yeux ?? null],
    ["Cheveux", figurant.couleur_cheveux ?? null],
  ];
  const mensurations: [string, string | null][] = [
    ["Hauteur", cm(figurant.taille_cm)],
    ["Poids", figurant.poids_kg ? `${figurant.poids_kg} kg` : null],
    ["Veste", figurant.veste ?? null],
    ["Pantalon", figurant.pantalon ?? null],
    ["Tour de tête", cm(figurant.tour_tete_cm)],
    ["Tour de cou", cm(figurant.tour_cou_cm)],
    ["Tour de poitrine", cm(figurant.tour_poitrine_cm)],
    ["Tour de taille", cm(figurant.tour_taille_cm)],
    ["Tour de hanches", cm(figurant.tour_hanches_cm)],
    ["Jambes ext.", cm(figurant.jambes_ext_cm)],
    ["Jambes int.", cm(figurant.jambes_int_cm)],
    ["Pointure", figurant.pointure ? String(figurant.pointure) : null],
    ["Gant", figurant.gant ? String(figurant.gant) : null],
    ["Carrure", cm(figurant.carrure_cm)],
    ["Yeux", figurant.couleur_yeux ?? null],
    ["Cheveux", figurant.couleur_cheveux ?? null],
  ];
  const mensurationsRemplies = mensurations.filter(([, v]) => v);
  const mensurationsManquantes = mensurations.filter(([, v]) => !v).map(([l]) => l.toLocaleLowerCase("fr-FR"));
  const vehicules = [
    figurant.vehicule_voiture && "Voiture",
    figurant.vehicule_velo && "Vélo",
    figurant.vehicule_moto && "Moto",
    figurant.vehicule_scooter && "Scooter",
  ]
    .filter(Boolean)
    .join(", ");
  const miseAJour = libelleMiseAJour(figurant.updated_at);
  const initiales = `${figurant.prenom?.[0] ?? ""}${figurant.nom?.[0] ?? ""}`.toLocaleUpperCase("fr-FR") || "?";
  const aujourdhui = aujourdhuiIsoParis();
  const journeesAVenir = (bookings ?? []).filter((b) => b.date >= aujourdhui).length;

  const BLOC = "flex flex-col gap-4 rounded-2xl border-2 border-border-strong bg-ink p-5 shadow-sm";
  const TITRE = "text-lg font-bold text-text";
  const PASTILLE = "whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold";
  const LIBELLE = "text-xs font-semibold uppercase tracking-wide text-text-muted";

  return (
    <div className="flex flex-col gap-6">
      <TitreOnglet titre={nomComplet(figurant) || "Fiche profil"} />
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

      {vientDEtreCreee && !aUnCompte && !figurant.est_comedien && (
        <section
          aria-label="Fiche créée"
          className="flex flex-col gap-3 rounded-2xl border-2 border-border-strong bg-ink-raised p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div>
            <p className="font-semibold text-text">✓ Fiche créée</p>
            <p className="text-sm text-text-muted">
              {peutInviter
                ? `Invite ${formatPrenom(figurant.prenom)} à créer son compte pour compléter sa fiche (mensurations, photos, disponibilités) et postuler aux annonces.`
                : "Ajoute son email dans Modifier pour pouvoir l'inviter à créer son compte et compléter sa fiche."}
            </p>
          </div>
          {peutInviter && <InviterCompteButton figurantId={figurant.id} dejaInvite={dejaInvite} />}
        </section>
      )}

      {/* En-tête de la fiche : le portrait en grand, le nom, les repères du casting et les actions. */}
      <header className="carte-cascade grid overflow-hidden rounded-2xl border-2 border-border-strong bg-ink shadow-sm md:grid-cols-[minmax(0,280px)_minmax(0,1fr)]">
        <div data-envol={id} data-photo-fiche={id} className="relative mx-auto mt-5 aspect-[3/4] w-44 overflow-hidden rounded-2xl bg-ink-raised-2 md:m-0 md:aspect-auto md:h-full md:min-h-[370px] md:w-full md:rounded-none">
          <PhotoArrivee id={id} />
          {portrait?.url ? (
            <ZoomableImage
              src={portrait.url}
              alt="Portrait"
              sizes="(min-width: 768px) 280px, 176px"
              gallery={galerie}
              index={galleryIndexOfUrl(galerie, portrait.url)}
            />
          ) : (
            <span className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[#4c3a78] text-white">
              <span className="select-none text-6xl font-bold">{initiales}</span>
              <span className="text-xs font-semibold">Pas encore de portrait</span>
            </span>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-4 p-5 md:p-6">
          <div className="flex flex-wrap gap-1.5">
            {figurant.est_comedien && <span className={cn(PASTILLE, "bg-coral text-ink")}>Rôle</span>}
            {/* Profil que l'équipe caste aussi dans des rôles : les deux pastilles (07/12/2026). Seule cette équipe le voit. */}
            {equipeComedien && (
              <>
                <span className={cn(PASTILLE, "bg-text text-ink")}>Profil</span>
                <span className={cn(PASTILLE, "bg-coral text-ink")}>Rôle</span>
              </>
            )}
            {!figurant.est_comedien && !equipeComedien && <span className={cn(PASTILLE, "bg-text text-ink")}>Profil</span>}
            {journeesAVenir > 0 && (
              <span className={cn(PASTILLE, "bg-turquoise text-white")}>
                {journeesAVenir} journée{journeesAVenir > 1 ? "s" : ""} à venir
              </span>
            )}
          </div>
          <div>
            <h1 className="flex flex-wrap items-baseline gap-x-3 gap-y-1 break-words text-4xl font-bold leading-tight text-text">
              <span>
                {figurant.civilite ? `${figurant.civilite} ` : ""}
                {nomComplet(figurant)}
              </span>
              {age !== null && age >= 0 && age <= 120 && <span className="text-2xl font-semibold text-text-muted">{age} ans</span>}
            </h1>
            <p className="mt-1 text-base text-text">
              📍 {figurant.ville ?? "Ville non renseignée"}
              {figurant.pronom ? ` · ${figurant.pronom}` : ""}
              {figurant.genre ? ` · ${figurant.genre}` : ""}
              {figurant.tranche_age ? ` · ${figurant.tranche_age}` : ""}
            </p>
            {/* Fraîcheur de la fiche (30/12/2026) : toute modification compte, qu'elle vienne de la personne ou de l'équipe. */}
            {miseAJour && <p className="mt-1 text-sm text-text-muted">🕓 {miseAJour}</p>}
            {/* Photos à rafraîchir (30/12/2026) : photos de plus d'un an, demande envoyée, ou photos refaites depuis. */}
            {phrasePhotos(etatPhotos ?? null, jourParis) && (
              <p className="mt-1 text-sm font-semibold text-text">{phrasePhotos(etatPhotos ?? null, jourParis)}</p>
            )}
            {/* Moins de 16 ans (30/12/2026) : la date à partir de laquelle on peut l'embaucher sans DRIEETS, bien en vue. */}
            {alerteFiche(figurant.date_naissance, jourParis) && (
              <p role="note" className="mt-2 w-fit rounded-xl border-2 border-text bg-ink px-3 py-1.5 text-sm font-bold text-text">
                ⚠️ {alerteFiche(figurant.date_naissance, jourParis)}
              </p>
            )}
            {/* Où en est le dossier, projet par projet (simple rappel : rien n'est bloqué ici). */}
            {alerteFiche(figurant.date_naissance, jourParis) && dossiersMineur.length === 0 && (
              <p className="mt-1 text-sm font-semibold text-text">{phraseDossier(null, jourParis)} pour l&apos;instant.</p>
            )}
            {dossiersMineur.length > 0 && (
              <ul aria-label="Dossiers mineur" className="mt-1 flex flex-col gap-0.5 text-sm text-text">
                {dossiersMineur.map((d) => (
                  <li key={d.projetId}>
                    <strong className="font-bold">{d.projetNom}</strong> : <span className="font-semibold">{phraseDossier(d, jourParis)}</span>
                    {voitMineurs && (
                      <>
                        {" "}
                        <Link href={`/projets/${d.projetId}/mineurs?enfant=${id}`} className="font-semibold underline">
                          Ouvrir le dossier
                        </Link>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {reperes.map(([label, valeur]) => (
              <div key={label} className={cn("rounded-xl border border-border px-3 py-2", valeur ? "bg-ink-raised" : "bg-ink")}>
                <dt className={LIBELLE}>{label}</dt>
                <dd className={cn("text-lg font-bold leading-tight", valeur ? "text-text" : "text-text-muted")}>{valeur ?? "—"}</dd>
              </div>
            ))}
          </dl>

          <div className="flex flex-col gap-2 text-sm text-text">
            {figurant.sensible && (
              <p className="w-fit rounded-full border-2 border-border-strong bg-ink px-3 py-1 text-sm font-semibold text-text">
                {voitSensibles
                  ? "🔒 Contact réservé : visible de Loïc, Mathieu, Marie et Jodie seulement"
                  : "🔒 Contact réservé : les coordonnées de ce profil ne sont pas affichées"}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <span aria-hidden>📞</span>
              <span className="font-semibold">{figurant.telephone ?? (figurant.sensible && !voitSensibles ? "Téléphone réservé" : "Téléphone non renseigné")}</span>
              {figurant.telephone && (
                <AnchorButton variant="ghost" taille="petit" href={smsConversationHref(figurant.telephone)}>
                  Ouvrir la conversation ↗
                </AnchorButton>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span aria-hidden>✉️</span>
              <span className="break-all font-semibold">{figurant.email ?? (figurant.sensible && !voitSensibles ? "Email réservé" : "Email non renseigné")}</span>
              {figurant.email && <CopyEmailButton email={figurant.email} />}
            </div>
            {mailRevenu && <MailRevenuAlerte figurantId={id} phrase={phraseMailRevenu(mailRevenu)} />}
          </div>

          <div className="mt-auto flex flex-wrap items-start gap-2 border-t border-border pt-4">
            <ButtonLink href={`/bookings/nouveau?figurant_id=${id}`}>+ Ajouter à un booking</ButtonLink>
            <EnvoyerEnCasting figurantId={id} nom={nomComplet(figurant)} />
            <AjouterContactsMac demande={{ type: "profils", figurantIds: [id] }} />
            <AddDatesPanel figurantId={id} projets={projets ?? []} />
            <ButtonLink href={`/figurants/${id}/fiche`} variant="secondary">
              Fiche mensuration
            </ButtonLink>
            <ButtonLink href={`/figurants/${id}/modifier`} variant="secondary">
              ✎ Modifier
            </ButtonLink>
            {voitSensibles && !figurant.acces_compte && (
              <ContactReserve figurantId={id} nom={nomComplet(figurant)} reserve={!!figurant.sensible} />
            )}
            {profile?.isOwner && <DeleteFigurantConfirm id={id} label={`${figurant.prenom} ${figurant.nom}`} />}
          </div>
        </div>
      </header>

      <ParcoursProfil parcours={parcours} className={BLOC} titreClassName={TITRE} />

      <section className={BLOC} aria-label="Listes">
        <h2 className={TITRE}>⭐ Listes de l&apos;équipe</h2>
        <ListesDuProfil figurantId={id} listes={listesFiche.listes} dedans={listesFiche.dedans} />
      </section>

      <div className="grid items-start gap-5 lg:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-5 lg:col-span-2">
          <section className={BLOC} aria-label="Photos">
            <h2 className={TITRE}>📷 Photos</h2>
            <PhotoDropzones figurantId={id} photos={photos} partie="personne" />
            {/* Photos à rafraîchir : la demande part d'ici, une personne à la fois (jamais une fiche « Rôle », ni deux fois en 30 jours). */}
            {!figurant.est_comedien && figurant.email && (
              <div className="empty:hidden">
                <DemanderPhotos
                  figurantId={id}
                  prenom={formatPrenom(figurant.prenom)}
                  nom={nomComplet(figurant)}
                  anciennes={photosAnciennes(etatPhotos ?? null, jourParis)}
                  dejaDemandees={demandeRecente(etatPhotos ?? null, jourParis)}
                />
              </div>
            )}
          </section>

          <section className={BLOC} aria-label="Mensurations">
            <h2 className={TITRE}>📏 Mensurations</h2>
            {mensurationsRemplies.length > 0 ? (
              <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
                {mensurationsRemplies.map(([label, valeur]) => (
                  <div key={label} className="rounded-xl border border-border bg-ink-raised px-3 py-2">
                    <dt className={LIBELLE}>{label}</dt>
                    <dd className="text-base font-bold text-text">{valeur}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-sm text-text-muted">Aucune mensuration indiquée.</p>
            )}
            {mensurationsManquantes.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border pt-3 text-sm text-text-muted">
                <span>À compléter : {mensurationsManquantes.join(", ")}</span>
                <ButtonLink href={`/figurants/${id}/modifier`} variant="ghost" taille="petit">
                  Compléter
                </ButtonLink>
              </div>
            )}
          </section>

          <section className={BLOC} aria-label="Langues, sports et aptitudes">
            <h2 className={TITRE}>🗣️ Langues, sports et aptitudes</h2>
            {figurant.langues?.length || figurant.sports?.length || figurant.aptitudes?.length ? (
              <AptitudesLecture figurant={figurant} />
            ) : (
              <p className="text-sm text-text-muted">Rien d&apos;indiqué. À compléter avec « Modifier ».</p>
            )}
          </section>

          <section className={BLOC} aria-label="Journées">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2 className={TITRE}>🎬 Journées</h2>
              <span className="rounded-full bg-text px-2.5 py-0.5 text-xs font-bold text-ink">{(bookings ?? []).length}</span>
              {journeesAVenir > 0 && <span className="text-sm text-text-muted">dont {journeesAVenir} à venir</span>}
            </div>
            {(bookings ?? []).length === 0 ? (
              <p className="text-sm text-text-muted">Aucun booking pour l&apos;instant.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {(bookings ?? []).map((b) => (
                  <li key={b.id}>
                    <Link
                      href={`/bookings/documents?projet_id=${b.projet_id}&date=${b.date}`}
                      className={cn(
                        "carte-survol flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-border px-4 py-2.5 text-sm",
                        b.date >= aujourdhui ? "bg-ink-raised" : "bg-ink"
                      )}
                    >
                      <span className="min-w-0">
                        <span className="font-bold text-text">
                          {formatDateShort(b.date)}
                          {b.heure_convocation ? ` · ${b.heure_convocation}` : ""}
                        </span>
                        <span className="text-text">
                          {" "}
                          — {b.projets?.nom}
                          {b.fonction ? ` · ${b.fonction}` : ""}
                        </span>
                      </span>
                      <span className="flex items-center gap-1.5">
                        {b.date < aujourdhui && <span className="text-xs text-text-muted">passée</span>}
                        <Badge tone={b.statut === "confirmé" ? "turquoise" : "default"}>{b.statut}</Badge>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={BLOC} aria-label="Messagerie interne">
            <div>
              <h2 className={TITRE}>💬 Messagerie interne</h2>
              <p className="mt-1 text-sm text-text-muted">
                Message direct dans l&apos;espace de la personne, sans passer par email ou SMS. Elle doit se connecter
                sur son compte pour le lire.
              </p>
            </div>
            <MessageriePanel
              figurantId={id}
              figurantEmail={figurant.email}
              figurantPrenom={figurant.prenom}
              messages={messagesEnriched}
              confirmedByProjet={Array.from(confirmedByProjet.entries()).map(([projetId, v]) => ({ projetId, ...v }))}
            />
          </section>
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <section className={BLOC} aria-label="Coordonnées">
            <h2 className={TITRE}>📇 Coordonnées</h2>
            {(figurant.est_comedien || figurant.agent_nom || figurant.agent_email || figurant.agent_telephone) && (
              <FigurantAgentPanel
                figurantId={figurant.id}
                agentNom={figurant.agent_nom}
                agentEmail={figurant.agent_email}
                agentTelephone={figurant.agent_telephone}
                agentAgence={figurant.agent_agence}
              />
            )}
            <dl className="flex flex-col gap-3">
              <div>
                <dt className={LIBELLE}>Date de naissance</dt>
                <dd className="text-base font-medium text-text">{figurant.date_naissance ? formatDateShort(figurant.date_naissance) : "—"}</dd>
              </div>
              <div>
                <dt className={LIBELLE}>Commune de naissance</dt>
                <dd className="text-base font-medium text-text">{figurant.commune_naissance ?? "—"}</dd>
              </div>
              <div>
                <dt className={LIBELLE}>Adresse</dt>
                <dd className="break-words text-base font-medium text-text">
                  {/* Adresse complète : rue, puis code postal et ville (demande de Loïc, 06/12/2026 : ils n'apparaissaient pas). */}
                  {[figurant.adresse, [figurant.code_postal, figurant.ville].filter(Boolean).join(" ")].filter(Boolean).join(", ") || "—"}
                </dd>
              </div>
              <div>
                <dt className={LIBELLE}>Mail utilisé dans Myrole</dt>
                <dd className="text-base font-medium text-text">
                  {figurant.email_myrole ? (
                    <span className="break-all">{figurant.email_myrole}</span>
                  ) : figurant.compte_myrole ? (
                    <Badge tone="turquoise">Compte créé (mail non renseigné)</Badge>
                  ) : (
                    "—"
                  )}
                </dd>
              </div>
              {figurant.logement_france && (
                <div>
                  <dt className={LIBELLE}>Peut loger en France</dt>
                  <dd className="break-words text-base font-medium text-text">{figurant.logement_france}</dd>
                </div>
              )}
              {costumes && costumes.length > 0 && (
                <div>
                  <dt className={LIBELLE}>Numéro(s) de costume</dt>
                  <dd className="text-base font-medium text-text">
                    {costumes.map((c, i) => (
                      <span key={c.id}>
                        {i > 0 && ", "}
                        <Badge tone="coral">{c.numero_costume}</Badge>
                        {c.projets?.nom ? ` (${c.projets.nom})` : ""}
                      </span>
                    ))}
                  </dd>
                </div>
              )}
            </dl>
          </section>

          {/* Véhicule à part (10/12/2026) : le type, la marque et la photo, jamais mêlée aux photos de la personne. */}
          <section className={BLOC} aria-label="Véhicule">
            <h2 className={TITRE}>🚗 Véhicule</h2>
            <p className="text-base font-medium text-text">
              {figurant.a_vehicule === null
                ? "Non renseigné"
                : figurant.a_vehicule
                  ? `Oui${vehicules ? ` : ${vehicules}` : ""}${figurant.vehicule_marque ? ` (${figurant.vehicule_marque})` : ""}`
                  : "Pas de véhicule"}
            </p>
            {(figurant.a_vehicule !== false || photos.some((p) => p.type === "vehicule")) && (
              <PhotoDropzones figurantId={id} photos={photos} partie="vehicule" />
            )}
            <p className="text-xs text-text-muted">
              La photo du véhicule reste ici : elle n&apos;apparaît dans les candidatures que si l&apos;annonce demande le
              véhicule, jamais dans un rôle de casting.
            </p>
          </section>

          <section className={BLOC} aria-label="Espace personnel">
            <h2 className={TITRE}>🔑 Espace personnel</h2>
            <AccesCompteToggle
              figurantId={figurant.id}
              actif={figurant.acces_compte}
              projetId={currentProjetId}
              peutRevoquer={aAccesComplet(profile)}
              sansEnvoi={peutInviter}
            />
            {peutInviter ? (
              <div className="flex flex-col gap-1">
                <p className="text-sm text-text-muted">
                  Pas encore de compte. Invite cette personne à en créer un : elle complètera sa fiche et pourra postuler.
                  {dejaInvite ? " Une invitation est déjà partie (voir l'historique des messages)." : ""}
                </p>
                <InviterCompteButton figurantId={figurant.id} dejaInvite={dejaInvite} />
              </div>
            ) : (
              figurant.acces_compte &&
              currentProjetId && (
                <SendEspacePersoButton figurantId={figurant.id} projetId={currentProjetId} email={figurant.email} aUnCompte={aUnCompte} />
              )
            )}
            <p className="border-t border-border pt-3 text-sm text-text">
              <span className="text-text-muted">Dernière connexion : </span>
              {figurant.last_seen_at ? formatDateTime(figurant.last_seen_at) : "Jamais connecté·e"}
            </p>
          </section>

          <section className={BLOC} aria-label="Disponibilités">
            <div>
              <h2 className={TITRE}>📅 Disponibilités</h2>
              <p className="mt-1 text-sm text-text-muted">
                Envoie ce lien à la personne pour qu&apos;elle déclare elle-même ses jours indisponibles.
              </p>
            </div>
            <CopyLink url={disponibiliteUrl} />
            <AvailabilityCalendar
              token={figurant.token_disponibilite}
              initialDates={(indispos ?? []).map((i) => i.date)}
              readOnly
            />
          </section>

          <section className={BLOC} aria-label="Liens">
            <h2 className={TITRE}>🔗 Liens</h2>
            {liens.length === 0 ? (
              <p className="text-sm text-text-muted">Aucun lien pour l&apos;instant.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {liens.map((l) => (
                  <li key={l.id} id={`efface-${l.id}`} className="flex items-center justify-between gap-2 text-sm">
                    <a href={l.url} target="_blank" rel="noreferrer" className="min-w-0 break-all font-medium text-text hover:text-coral">
                      {l.label} — {l.url}
                    </a>
                    <DeleteLienButton lienId={l.id} figurantId={id} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          {(figurant.tags.length > 0 || figurant.notes_internes) && (
            <section className={BLOC} aria-label="Suivi interne">
              <h2 className={TITRE}>🏷️ Suivi interne</h2>
              {figurant.tags.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {figurant.tags.map((t) => (
                    <Badge key={t} tone="yellow">
                      {t}
                    </Badge>
                  ))}
                </div>
              )}
              {figurant.notes_internes && <p className="whitespace-pre-wrap text-sm text-text">{figurant.notes_internes}</p>}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
