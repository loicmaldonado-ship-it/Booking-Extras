import { ageOnDate } from "@/lib/minors/model";
import { dossiersOuverts } from "@/lib/minors/etat-dossiers";
import { etatDossier } from "@/lib/minors/seize-ans-regles";
import { journeeDuJour } from "@/lib/bookings/journee-du-jour";
import { TitreOnglet } from "@/components/titre-onglet";
import { titrePage, jourCourt } from "@/lib/onglet/titre-regles";
import { nomComplet } from "@/lib/noms";
import { getCandidatureParFigurant } from "@/lib/candidatures/documents";
import { getLiens, dernierVoteParProfil } from "@/lib/validation/data";
import { getEnvoisJournee } from "@/lib/messages/envois";
import { listerFonctionsProjet } from "@/lib/projets/fonctions";
import { trierParNom } from "@/lib/noms";
import Link from "@/components/ui/lien";
import { getModelesEquipe } from "@/lib/templates/equipe";
import { piecesDesJournees, piecesDesModeles } from "@/lib/pieces/data";
import { getPhotosDocumentsProjet } from "@/lib/documents/photos-projet";
import { createAdminClient } from "@/lib/supabase/admin";
import { Card, Badge } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { type Row, type MessageRow } from "@/components/bookings/bookings-table";
import { type EssayageRow, type BookedFigurant } from "@/components/bookings/essayages-panel";
import { type CovoiturageRow } from "@/components/bookings/covoiturage-board";
import { JourneeTabs } from "@/components/bookings/journee-tabs";
import { QuickAddFigurant } from "@/components/bookings/quick-add-figurant";
import { AjoutRapideBooking } from "@/components/bookings/ajout-rapide-booking";
import { ModifierPdt, BandeauJourneeBasculee } from "@/components/bookings/modifier-pdt";
import { BoutonDecalerConvocation } from "@/components/bookings/decaler-convocation";
import { personnesDecalage } from "@/lib/bookings/decalage-regles";
import { MODELE_PDT_DEFAUT } from "@/lib/bookings/pdt";
import { DupliquerJournee } from "@/components/bookings/dupliquer-journee";
import { getPhotosByFigurantId, getPortraitsByFigurantId, pickPortrait } from "@/lib/documents/data";
import { couplesDuProjet } from "@/lib/bookings/couples";
import { getJournees } from "@/lib/bookings/journees";
import { getBesoinsByJournee } from "@/lib/bookings/besoins";
import { getJourneePartageLien } from "@/lib/partage/actions";
import { getSiteOrigin } from "@/lib/partage/data";
import { aujourdhuiIsoParis, formatDateLong } from "@/lib/format-date";
import { projetNomPublic } from "@/lib/projets/types";
import { EnteteProjet, prechargerEnteteProjet } from "@/components/bookings/entete-projet";
import { BoutonJournees, SupprimerJourneeVide } from "@/components/bookings/bouton-journees";
import { RangeeJournees } from "@/components/bookings/rangee-journees";
import { getUnreviewedReplies } from "@/lib/email/inbox";
import { requireProjetAccess, getCurrentProfile, getAccessibleProjetIds } from "@/lib/auth/session";
import { derniersEchanges } from "@/lib/messages/derniers-echanges";
import { lireMailsRevenus, mailRevenuDe } from "@/lib/email/mails-revenus";
import { ailleursParFigurant } from "@/lib/bookings/journee-regles";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { lireParLots } from "@/lib/supabase/par-lots";
import { COLONNES_GEO, type ProfilGeo } from "@/lib/geo/figurant-geo";
import { geoAJour } from "@/lib/geo/geocode";
import { isOwner } from "@/lib/auth/owner";
import { getIndisponibilitesForFigurants } from "@/lib/figurants/disponibilites";
import { getProjetSignatureOrOwnerName } from "@/lib/projets/signature";
import type { ProjetIndemnite } from "@/lib/indemnites/types";
import { baremePourEquipes, cleEquipeProjet } from "@/lib/bareme/equipe";
import type { BaremeMajoration, MajorationValeurType } from "@/lib/bareme/types";
import type { CovoiturageRole } from "@/lib/bookings/types";

export const dynamic = "force-dynamic";

type BookingAilleursLu = { figurant_id: string; projet_id: string; statut: string; projets: { nom: string } | null };

type BookingRow = Omit<Row, "portraitUrl"> & {
  figurant_id: string;
  covoiturage_role: CovoiturageRole | null;
  covoiturage_lieu_depart: string | null;
  covoiturage_places_disponibles: number | null;
  covoiturage_conducteur_id: string | null;
};

export default async function JourneeDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ projet_id?: string; date?: string; onglet?: string }>;
}) {
  const { projet_id, date, onglet } = await searchParams;

  if (!projet_id || !date) {
    return (
      <div className="flex flex-col gap-6">
        <h1 className="text-3xl font-semibold">Journée</h1>
        <Card>
          <p className="text-sm text-text-muted">
            Choisis une journée depuis la liste des <Link href="/bookings" className="text-coral hover:underline">bookings</Link>.
          </p>
        </Card>
      </div>
    );
  }
  await requireProjetAccess(projet_id);
  const profile = await getCurrentProfile();
  prechargerEnteteProjet(projet_id, profile);

  const supabase = createAdminClient();
  // La liste des profils pour « + Ajouter un profil » n'est plus chargée ici, seulement au clic (choix-actions.ts).

  // Audit du 05/12/2026 : la page enchaînait une vingtaine de lectures l'une après l'autre. Elles partent maintenant
  // en trois vagues — 1) tout ce qui ne dépend que du projet et de la date, 2) tout ce qui dépend des personnes
  // bookées, 3) les visages de secours — et toute liste de personnes est lue par lots (voir par-lots.ts).
  // Vitesse (12/12/2026) : la signature enchaîne deux lectures (projet, puis propriétaire) et ne sert qu'à l'affichage
  // final — elle part tout de suite et n'est attendue qu'avec la deuxième vague, au lieu de retenir la première.
  const signatureDemandee = getProjetSignatureOrOwnerName(supabase, projet_id);
  signatureDemandee.catch(() => {});
  const [
    { data: projet },
    { data: bookingsRaw },
    templates,
    { data: projetIndemnites },
    journees,
    fonctionsProjet,
    envois,
    liensMes,
    journeePartage,
    publicOrigin,
    { data: lienTenues },
  ] = await Promise.all([
    supabase
      .from("projets")
      .select("nom, confidentiel, lieu, date_debut, date_fin, convention, covoiturage_tarif_base, covoiturage_tarif_passager, modele_message_pdt")
      .eq("id", projet_id)
      .single(),
    fetchAll<BookingRow>((from, to) =>
      supabase
        .from("bookings")
        .select(
          "id, date, heure_convocation, fonction, cachet, statut, convocation_envoyee, convocation_envoyee_le, annonce_le, heure_annoncee, lieu_annonce, reponse_recue, reponse_recue_le, reponse_booking, arrive_le, notes, figurant_id, covoiturage_role, covoiturage_lieu_depart, covoiturage_places_disponibles, covoiturage_conducteur_id, figurants!bookings_figurant_id_fkey(prenom, nom, ville, code_postal, email, telephone, genre, date_naissance, compte_myrole, a_vehicule, vehicule_voiture, vehicule_velo, vehicule_moto, vehicule_scooter), projets(nom, confidentiel, nom_code, lieu, signature)"
        )
        .eq("projet_id", projet_id)
        .eq("date", date)
        .order("heure_convocation")
        .order("id")
        .range(from, to)
        .returns<BookingRow[]>()
    ),
    getModelesEquipe(),
    supabase
      .from("projet_indemnites")
      .select("*")
      .eq("projet_id", projet_id)
      .order("created_at")
      .returns<ProjetIndemnite[]>(),
    getJournees(projet_id),
    listerFonctionsProjet(projet_id),
    getEnvoisJournee(projet_id, date),
    getLiens({ projetId: projet_id }),
    getJourneePartageLien(projet_id, date),
    getSiteOrigin(),
    // Lien de l'équipe costume (onglet 🧥 Tenues).
    supabase.from("partage_liens").select("token").eq("projet_id", projet_id).eq("type", "tenues").maybeSingle(),
  ]);

  // Règle du site : ordre alphabétique (nom, puis prénom).
  const rawBookings = trierParNom(bookingsRaw, (b) => b.figurants);
  const figurantIds = rawBookings.map((b) => b.figurant_id);
  const bookingIds = rawBookings.map((b) => b.id);
  const currentIndex = journees.findIndex((j) => j.date === date);
  const currentJournee = currentIndex >= 0 ? journees[currentIndex] : null;
  const prevJournee = currentIndex > 0 ? journees[currentIndex - 1] : null;
  // « 📍 Aujourd'hui » : la journée du jour, sinon la prochaine à venir (rien une fois le tournage terminé).
  const cibleJour = journeeDuJour(journees, aujourdhuiIsoParis());
  const nextJournee =
    currentIndex >= 0 && currentIndex < journees.length - 1 ? journees[currentIndex + 1] : null;
  // Dernier avis de la MES (lien de validation Bookings) par figurant·e.
  const avisMes = dernierVoteParProfil(liensMes.votes);

  type MessageBrut = Omit<MessageRow, "auteur" | "journee"> & { figurant_id: string; booking_id: string | null; auteur: { prenom: string | null; nom: string | null } | null };
  type IndemniteLiee = { booking_id: string; projet_indemnites: { id: string; label: string; montant: number } | null };
  type MajorationLiee = { booking_id: string; bareme_majorations: { id: string; label: string; valeur_type: MajorationValeurType; valeur: number | null } | null };

  // Mineur·es de la journée : leur dossier est-il complet (réponse du contrôle ci-dessous) et ouvert ?
  const dossiersComplets = new Map<string, boolean>();
  const mineursDeLaJournee = [
    ...new Set(bookingsRaw.filter((b) => b.statut !== "annulé" && (ageOnDate(b.figurants?.date_naissance, b.date) ?? 18) < 18).map((b) => b.figurant_id)),
  ];
  const [
    ageAlerts,
    candidatureParFigurant,
    piecesConvocation,
    piecesModeles,
    besoins,
    photosByFigurant,
    photosTrombi,
    { data: messagesRaw },
    { data: essayagesRaw },
    indispoMap,
    { data: allProjetBookingsRaw },
    { data: bookingIndemnitesRaw },
    baremeMajorations,
    { data: bookingMajorationsRaw },
    { data: geoRows },
    { data: rebookRaw },
    { data: ailleursBrut },
    projetsVisibles,
    dossiersMineursOuverts,
    echanges,
    mailsRevenus,
    initialReplies,
    resolvedSignature,
  ] = await Promise.all([
    Promise.all(bookingsRaw.filter(b => b.statut !== "annulé").map(async b => {
      const age = ageOnDate(b.figurants?.date_naissance, b.date);
      if (age === null) return `${nomComplet(b.figurants ?? { prenom: "Profil", nom: "" })} : date de naissance à compléter`;
      if (age >= 18) return null;
      const { data: complete, error } = await supabase.rpc("minor_dossier_complete", { p_project: projet_id, p_child: b.figurant_id, p_date: b.date });
      dossiersComplets.set(b.figurant_id, !error && complete === true);
      return error || complete !== true ? `${nomComplet(b.figurants ?? { prenom: "Profil", nom: "" })} : dossier mineur incomplet ou non vérifié` : null;
    })),
    getCandidatureParFigurant(projet_id, figurantIds),
    // Fichiers joints : à la convocation de cette journée, et à chaque modèle de message de l'équipe.
    currentJournee ? piecesDesJournees([currentJournee.id]).then((p) => p[currentJournee.id] ?? []) : Promise.resolve([]),
    piecesDesModeles((templates ?? []).map((t) => t.id)),
    currentJournee ? getBesoinsByJournee(currentJournee.id) : Promise.resolve([]),
    // Photothèque complète (galerie) + photo principale choisie pour les
    // trombis de ce projet (Booking → 📷 Photos).
    getPhotosByFigurantId(figurantIds),
    getPhotosDocumentsProjet(projet_id, figurantIds),
    lireParLots<MessageBrut>(figurantIds, (lot, from, to) =>
      supabase
        .from("figurant_messages")
        .select("id, figurant_id, booking_id, sender, categorie, sujet, corps, created_at, repondu, mail_message_id, lu_gmail_le, auteur:profiles!figurant_messages_envoye_par_fkey(prenom, nom)")
        .in("figurant_id", lot)
        .neq("categorie", "espace_perso")
        .or(`projet_id.is.null,projet_id.eq.${projet_id}`)
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to)
        .returns<MessageBrut[]>()
    ),
    // Essayages des personnes de la journée (avec leur numéro de costume : une seule lecture au lieu de deux).
    lireParLots<EssayageRow & { numero_costume: string | null }>(figurantIds, (lot, from, to) =>
      supabase
        .from("essayages")
        .select("id, numero, date, heure, lieu, statut, figurant_id, numero_costume")
        .eq("projet_id", projet_id)
        .in("figurant_id", lot)
        .order("id")
        .range(from, to)
        .returns<(EssayageRow & { numero_costume: string | null })[]>()
    ),
    getIndisponibilitesForFigurants(projet_id, figurantIds),
    // Raccord = personne CONFIRMÉE ce jour-là et confirmée sur au moins une
    // autre journée du même projet (badge R, dates déroulables), même si elle
    // est indispo ou annulée sur d'autres jours. Sur une journée où elle
    // n'est pas confirmée, pas de R.
    lireParLots<{ id: string; figurant_id: string; date: string; statut: string }>(figurantIds, (lot, from, to) =>
      supabase
        .from("bookings")
        .select("id, figurant_id, date, statut")
        .eq("projet_id", projet_id)
        .in("figurant_id", lot)
        .order("date", { ascending: true })
        .order("id")
        .range(from, to)
    ),
    lireParLots<IndemniteLiee>(bookingIds, (lot, from, to) =>
      supabase
        .from("booking_indemnites")
        .select("booking_id, projet_indemnites(id, label, montant)")
        .in("booking_id", lot)
        .order("booking_id")
        .order("id")
        .range(from, to)
        .returns<IndemniteLiee[]>()
    ),
    // Barème de l'équipe du projet (barème par équipe).
    projet?.convention
      ? (async () => {
          const cle = await cleEquipeProjet(supabase, projet_id);
          const { majorations } = cle ? await baremePourEquipes(supabase, [cle], projet.convention) : { majorations: [] };
          return majorations as BaremeMajoration[];
        })()
      : Promise.resolve([] as BaremeMajoration[]),
    lireParLots<MajorationLiee>(bookingIds, (lot, from, to) =>
      supabase
        .from("booking_majorations")
        .select("booking_id, bareme_majorations(id, label, valeur_type, valeur)")
        .in("booking_id", lot)
        .order("booking_id")
        .order("id")
        .range(from, to)
        .returns<MajorationLiee[]>()
    ),
    // Position des adresses pour la carte du covoiturage (calculée à l'ouverture de la carte pour celles qui
    // manquent) : l'adresse elle-même ne part pas au navigateur, seulement la position.
    lireParLots<ProfilGeo>(figurantIds, (lot, from, to) =>
      supabase.from("figurants").select(COLONNES_GEO).in("id", lot).order("id").range(from, to).returns<ProfilGeo[]>()
    ),
    // Ancienne journée d'une modification du PDT : combien attendent encore
    // d'être traité·es sur la nouvelle date.
    currentJournee?.pdt_vers
      ? lireParLots<{ id: string }>(bookingIds, (lot, from, to) =>
          supabase.from("bookings").select("id").in("rebook_depuis_booking_id", lot).order("id").range(from, to)
        )
      : Promise.resolve({ data: [] as { id: string }[] }),
    // Même jour, autre projet (30/12/2026) : « ⚠️ Aussi sur … ce jour-là » sur la carte. Seuls les projets que la
    // personne connectée peut voir sont nommés (filtre ci-dessous).
    lireParLots<BookingAilleursLu>(figurantIds, (lot, from, to) =>
      supabase
        .from("bookings")
        .select("figurant_id, projet_id, statut, projets(nom)")
        .eq("date", date)
        .neq("projet_id", projet_id)
        .in("figurant_id", lot)
        .order("id")
        .range(from, to)
        .returns<BookingAilleursLu[]>()
    ),
    profile ? getAccessibleProjetIds(profile) : Promise.resolve([] as string[]),
    // Réponses des seules personnes bookées dans cette journée.
    // Dossiers DRIEETS ouverts sur ce projet pour les mineur·es de la journée (une lecture, vide s'il n'y en a pas).
    dossiersOuverts(projet_id, mineursDeLaJournee),
    // Sur chaque carte : « Éléa lui a écrit il y a 2 jours » et « ⚠️ Mail revenu » (30/12/2026).
    derniersEchanges(projet_id, figurantIds),
    lireMailsRevenus(rawBookings.map((b) => b.figurants?.email)),
    getUnreviewedReplies(projet_id, figurantIds),
    signatureDemandee,
  ]);
  const ailleurs = ailleursParFigurant(
    (ailleursBrut ?? []).map((b) => ({ figurantId: b.figurant_id, projetId: b.projet_id, projetNom: b.projets?.nom ?? "un autre projet", statut: b.statut })),
    new Set(projetsVisibles ?? [])
  );
  const unresolvedAgeAlerts = ageAlerts.filter((message): message is string => message !== null);
  const rebookEnAttente = rebookRaw.length;

  const dateParBooking = new Map<string, string>([
    ...allProjetBookingsRaw.map((b) => [b.id, b.date] as [string, string]),
    ...rawBookings.map((b) => [b.id, b.date] as [string, string]),
  ]);
  const messagesByFigurant: Record<string, MessageRow[]> = {};
  for (const m of messagesRaw.sort((x, y) => y.created_at.localeCompare(x.created_at))) {
    const { booking_id, ...message } = m;
    // La journée du booking auquel le message est rattaché : l'historique d'un profil se range par journée.
    (messagesByFigurant[m.figurant_id] ??= []).push({
      ...message,
      auteur: m.auteur ? nomComplet(m.auteur) : null,
      journee: booking_id ? (dateParBooking.get(booking_id) ?? null) : null,
    });
  }

  const essaiOkFigurantIds = new Set(essayagesRaw.filter((e) => e.statut === "fait").map((e) => e.figurant_id));
  const numeroCostumeByFigurant = new Map(
    essayagesRaw.filter((e) => e.numero_costume).map((e) => [e.figurant_id, e.numero_costume as string])
  );

  const otherDatesByFigurant = new Map<string, { date: string; statut: string }[]>();
  const raccordFigurantIds = new Set<string>();
  for (const b of allProjetBookingsRaw.sort((x, y) => x.date.localeCompare(y.date))) {
    if (b.date === date) continue;
    const list = otherDatesByFigurant.get(b.figurant_id) ?? [];
    list.push({ date: b.date, statut: b.statut });
    otherDatesByFigurant.set(b.figurant_id, list);
    if (b.statut === "confirmé") raccordFigurantIds.add(b.figurant_id);
  }

  const indemnitesByBooking = new Map<string, { id: string; label: string; montant: number }[]>();
  for (const bi of bookingIndemnitesRaw) {
    if (!bi.projet_indemnites) continue;
    const list = indemnitesByBooking.get(bi.booking_id) ?? [];
    list.push(bi.projet_indemnites);
    indemnitesByBooking.set(bi.booking_id, list);
  }

  const majorationsByBooking = new Map<string, { id: string; label: string; valeur_type: MajorationValeurType; valeur: number | null }[]>();
  for (const bm of bookingMajorationsRaw) {
    if (!bm.bareme_majorations) continue;
    const list = majorationsByBooking.get(bm.booking_id) ?? [];
    list.push(bm.bareme_majorations);
    majorationsByBooking.set(bm.booking_id, list);
  }

  const bookings: Row[] = rawBookings.map((b) => ({
    ...b,
    // La signature calibrée sur le projet prime ; sans elle, le nom de la
    // cheffe propriétaire (jamais une formule générique type "L'équipe
    // casting") — voir getProjetSignatureOrOwnerName.
    projets: b.projets ? { ...b.projets, signature: b.projets.signature || resolvedSignature } : b.projets,
    portraitUrl:
      photosTrombi.get(b.figurant_id)?.[0]?.url ?? pickPortrait(photosByFigurant.get(b.figurant_id), projet_id)?.url ?? null,
    photos: photosByFigurant.get(b.figurant_id) ?? [],
    essaiOk: essaiOkFigurantIds.has(b.figurant_id),
    numeroCostume: numeroCostumeByFigurant.get(b.figurant_id) ?? null,
    indispoMotif: indispoMap.get(`${b.figurant_id}|${b.date}`),
    raccord: b.statut === "confirmé" && raccordFigurantIds.has(b.figurant_id),
    autresDates: otherDatesByFigurant.get(b.figurant_id) ?? [],
    ailleurs: ailleurs.get(b.figurant_id) ?? [],
    echange: echanges.get(b.figurant_id) ?? null,
    mailRevenu: mailRevenuDe(mailsRevenus, b.figurants),
    dossierMineur: dossiersComplets.has(b.figurant_id)
      ? {
          etat: etatDossier(dossiersMineursOuverts.has(b.figurant_id), dossiersComplets.get(b.figurant_id) === true),
          commission: dossiersMineursOuverts.get(b.figurant_id)?.commission ?? null,
          avis: dossiersMineursOuverts.get(b.figurant_id)?.avis ?? null,
        }
      : null,
    indemnites: indemnitesByBooking.get(b.id) ?? [],
    majorations: majorationsByBooking.get(b.id) ?? [],
    candidatureId: candidatureParFigurant.get(b.figurant_id) ?? null,
    mes: (() => {
      const a = avisMes.get(b.figurant_id);
      return a ? { vote: a.vote, qui: a.visiteur_role ? `${a.visiteur_nom} (${a.visiteur_role})` : a.visiteur_nom, note: a.note } : null;
    })(),
  }));
  const geoParFigurant = new Map(geoRows.map((g) => [g.id, g]));
  // Visage de la carte : à défaut de portrait ci-dessus, une autre photo de la fiche (tenue, autre).
  const sansPortrait = rawBookings
    .filter((b) => !(photosTrombi.get(b.figurant_id)?.[0]?.url ?? pickPortrait(photosByFigurant.get(b.figurant_id), projet_id)?.url))
    .map((b) => b.figurant_id);
  const [visagesDeSecours, couples] = await Promise.all([getPortraitsByFigurantId(sansPortrait), couplesDuProjet(projet_id)]);
  // Couples (candidature à deux, ou posés par l'équipe) : chaque carte porte son ou sa partenaire, pour l'ouvrir sur place et garder les deux
  // côte à côte. Son visage vient de la journée s'il ou elle y est, sinon de sa fiche.
  const partenaireDe = new Map(bookings.flatMap((b) => {
    const p = b.figurant_id ? couples.get(b.figurant_id) : undefined;
    return p && b.figurant_id ? [[b.figurant_id, p] as const] : [];
  }));
  if (partenaireDe.size > 0) {
    const visageJournee = new Map(bookings.map((b) => [b.figurant_id, b.portraitUrl ?? visagesDeSecours.get(b.figurant_id ?? "") ?? null]));
    const horsJournee = [...new Set([...partenaireDe.values()].map((p) => p.id).filter((id) => !visageJournee.has(id)))];
    const visagesHorsJournee = horsJournee.length > 0 ? await getPortraitsByFigurantId(horsJournee) : new Map<string, string>();
    for (const b of bookings) {
      const p = b.figurant_id ? partenaireDe.get(b.figurant_id) : undefined;
      if (p) b.partenaire = { id: p.id, prenom: p.prenom, nom: p.nomFamille, ville: p.ville, portraitUrl: visageJournee.get(p.id) ?? visagesHorsJournee.get(p.id) ?? null, manuel: p.manuel };
    }
  }
  const covoiturageRows: CovoiturageRow[] = rawBookings.map((b) => {
    const g = geoParFigurant.get(b.figurant_id);
    const aLocaliser = !!g && !geoAJour(g);
    return {
      ...b,
      portraitUrl:
        photosTrombi.get(b.figurant_id)?.[0]?.url ?? pickPortrait(photosByFigurant.get(b.figurant_id), projet_id)?.url ?? visagesDeSecours.get(b.figurant_id) ?? null,
      lat: aLocaliser ? null : (g?.lat ?? null),
      lng: aLocaliser ? null : (g?.lng ?? null),
      aLocaliser,
    };
  });

  const essayageFigurants: BookedFigurant[] = rawBookings
    .filter((b) => b.figurants)
    .map((b) => ({ id: b.figurant_id, prenom: b.figurants!.prenom, nom: b.figurants!.nom }))
    .filter((f, i, arr) => arr.findIndex((x) => x.id === f.id) === i);

  const confirmes = bookings.filter((b) => b.statut === "confirmé").length;
  const enAttente = bookings.filter((b) =>
    ["proposé", "envoyé", "creneau_propose", "attente_reponse_booking", "a_relancer", "doit_rappeler", "a_rappeler", "attente_validation", "valide"].includes(b.statut)
  ).length;

  return (
    <div className="flex flex-col gap-6">
      {/* Bookings en une seule page (12/12/2026, Loïc : « on passe trop d'une page à une autre ») : le bandeau du
          projet et ses boutons (Changer de projet, Vue globale, Activité, Candidatures, Casting), les onglets Journées /
          Essayages / Réserve / Liens de validation, puis la journée ouverte. Il n'y a plus de page de liste. */}
      <TitreOnglet titre={titrePage("Bookings", projet?.nom, jourCourt(date))} />
      <EnteteProjet
        projetId={projet_id}
        projet={{
          nom: projet?.nom ?? "",
          confidentiel: projet?.confidentiel,
          lieu: projet?.lieu,
          date_debut: projet?.date_debut,
          date_fin: projet?.date_fin,
        }}
        actif="journees"
      />

      <section aria-label="Journée de tournage" className="flex flex-col gap-4 rounded-2xl border border-border bg-ink px-5 py-4 shadow-sm sm:px-7">
        {/* key : en changeant de journée, la rangée se remet sur le mois de la journée ouverte. */}
        <RangeeJournees
          key={date}
          projetId={projet_id}
          date={date}
          journees={journees.map((j) => ({ id: j.id, date: j.date, numero: j.numero }))}
          avant={
            <>
            {cibleJour && cibleJour.journee.date !== date ? (
              <ButtonLink
                variant="secondary"
                taille="petit"
                className="mb-1.5 shrink-0"
                href={`/bookings/documents?projet_id=${projet_id}&date=${cibleJour.journee.date}`}
                title={`J${cibleJour.journee.numero} · ${formatDateLong(cibleJour.journee.date)}`}
              >
                {cibleJour.exact ? "📍 Aujourd'hui" : "📍 Prochaine journée"}
              </ButtonLink>
            ) : null}
            {prevJournee ? (
              <ButtonLink variant="secondary" taille="petit" className="mb-1.5 shrink-0" href={`/bookings/documents?projet_id=${projet_id}&date=${prevJournee.date}`} aria-label={`Journée précédente : J${prevJournee.numero}`}>
                ← Précédente
              </ButtonLink>
            ) : null}
            </>
          }
          apres={
            <>
              <BoutonJournees
                projetId={projet_id}
                existantes={Object.fromEntries(journees.map((j) => [j.date, j.numero]))}
                debutProjet={projet?.date_debut ?? null}
                finProjet={projet?.date_fin ?? null}
                aujourdhui={aujourdhuiIsoParis()}
              />
              {nextJournee ? (
                <ButtonLink variant="secondary" taille="petit" className="mb-1.5 shrink-0" href={`/bookings/documents?projet_id=${projet_id}&date=${nextJournee.date}`} aria-label={`Journée suivante : J${nextJournee.numero}`}>
                  Suivante →
                </ButtonLink>
              ) : null}
            </>
          }
        />
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <h2 className="text-2xl font-bold text-text first-letter:uppercase">
              {currentJournee ? `J${currentJournee.numero} · ` : ""}
              {formatDateLong(date)}
            </h2>
            <span className="flex flex-wrap gap-1.5">
              <Badge tone="turquoise">{confirmes} confirmé·e{confirmes > 1 ? "s" : ""}</Badge>
              <Badge tone="yellow">{enAttente} en attente</Badge>
              <Badge>{bookings.length} au total</Badge>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <QuickAddFigurant projetId={projet_id} date={date} alreadyBookedIds={figurantIds} />
            <AjoutRapideBooking projetId={projet_id} date={date} />
            <ModifierPdt projetId={projet_id} date={date} modeleInitial={projet?.modele_message_pdt || MODELE_PDT_DEFAUT} />
            {/* Convocation déjà partie et heure décalée par le plateau : l'heure change avec le message qui prévient. */}
            <BoutonDecalerConvocation
              projetId={projet_id}
              date={date}
              dateLongue={formatDateLong(date)}
              projetNom={projetNomPublic(bookings[0]?.projets ?? null, "notre tournage")}
              signature={bookings[0]?.projets?.signature ?? ""}
              personnes={personnesDecalage(bookings)}
              publicOrigin={publicOrigin}
            />
            {currentJournee && (
              <DupliquerJournee
                projetId={projet_id}
                date={date}
                nbProfils={bookings.filter((b) => !["annulé", "indisponible", "a_rebooker"].includes(b.statut)).length}
              />
            )}
            {currentJournee && bookings.length === 0 && <SupprimerJourneeVide journeeId={currentJournee.id} />}
          </div>
        </div>
      </section>

      {unresolvedAgeAlerts.length > 0 && (
        <div role="status" className="rounded-xl border border-yellow/50 bg-yellow/10 p-3 text-sm">
          <p className="font-semibold">Âge ou dossier à vérifier avant convocation</p>
          <ul className="mt-1 list-disc pl-5">{unresolvedAgeAlerts.map((message, index) => <li key={index}>{message}</li>)}</ul>
          <ButtonLink variant="ghost" taille="petit" className="mt-2" href={`/projets/${projet_id}/mineurs`}>Ouvrir les dossiers mineurs</ButtonLink>
        </div>
      )}

      {currentJournee?.pdt_vers && (
        <BandeauJourneeBasculee
          projetId={projet_id}
          date={date}
          pdtVers={currentJournee.pdt_vers}
          enAttente={rebookEnAttente}
          restants={bookings.length}
        />
      )}

      <JourneeTabs
        ongletInitial={onglet === "messages" || onglet === "tenues" || onglet === "pointage" ? onglet : undefined}
        lienTenues={lienTenues?.token ?? null}
        bookings={bookings}
        canExport={isOwner(profile)}
        templates={templates ?? []}
        essayageFigurants={essayageFigurants}
        essayages={essayagesRaw ?? []}
        covoiturageRows={covoiturageRows}
        projetId={projet_id}
        date={date}
        besoins={besoins}
        fonctionsProjet={fonctionsProjet}
        envois={envois}
        journeeId={currentJournee?.id ?? null}
        piecesConvocation={piecesConvocation}
        piecesModeles={piecesModeles}
        totalRequis={currentJournee?.total_requis ?? null}
        journeeLieu={currentJournee?.lieu ?? null}
        projetLieu={projet?.lieu ?? null}
        covoiturageTarifBase={projet?.covoiturage_tarif_base ?? 15}
        covoiturageTarifPassager={projet?.covoiturage_tarif_passager ?? 5}
        autresDates={journees.filter((j) => j.date !== date).map((j) => j.date)}
        initialReplies={initialReplies}
        messagesByFigurant={messagesByFigurant}
        convocationSettings={{
          precisions: currentJournee?.convocation_precisions ?? null,
          hmc: currentJournee?.convocation_hmc ?? null,
          accessoires: currentJournee?.convocation_accessoires ?? null,
          commentaires: currentJournee?.convocation_commentaires ?? null,
        }}
        journeePartage={journeePartage}
        publicOrigin={publicOrigin}
        projetIndemnites={projetIndemnites ?? []}
        baremeMajorations={baremeMajorations ?? []}
      />
    </div>
  );
}
