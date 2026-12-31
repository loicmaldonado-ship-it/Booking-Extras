import { alerteDistance, pointValide, type AlerteDistance } from "@/lib/geo/distance";
import { TitreOnglet } from "@/components/titre-onglet";
import { titrePage } from "@/lib/onglet/titre-regles";
import { COLONNES_GEO, localiserProfils, pointDuProfil, type ProfilGeo } from "@/lib/geo/figurant-geo";
import { geoAJour } from "@/lib/geo/geocode";
import { ReprendreJours } from "@/components/candidatures/reprendre-jours";
import { construireJoursReprise } from "@/lib/candidatures/jours-panel-snapshot";
import { comparerNoms, nomComplet } from "@/lib/noms";
import { createAdminClient } from "@/lib/supabase/admin";
import { Badge } from "@/components/ui/card";
import { Select } from "@/components/ui/field";
import { Button, ButtonLink } from "@/components/ui/button";
import { classeTitreProjet } from "@/components/projets/polices-titre";
import { grouperParProjet } from "@/lib/projets/grouper";
import Link from "@/components/ui/lien";
import { notFound, redirect } from "next/navigation";
import { setCurrentProjet } from "@/lib/projet-context";
import { cn } from "@/lib/cn";
import { CompteurAnime } from "@/components/ui/compteur-anime";
import { ModifierAnnonceFenetre } from "@/components/annonces/modifier-annonce-fenetre";
import { CopyLink } from "@/components/annonces/copy-link";
import { BackLink } from "@/components/ui/back-link";
import { getSiteOrigin } from "@/lib/partage/data";
import { CandidaturesTable, type Row, type CandidatureSummary } from "@/components/candidatures/candidatures-table";
import { FiltresCandidatures } from "@/components/candidatures/filtres-candidatures";
import { ORDRES, lireAge, type Ordre } from "@/lib/candidatures/filtres";
import { NouvelOnglet } from "@/components/candidatures/nouvel-onglet";
import { OngletRenommable } from "@/components/candidatures/onglet-renommable";
import type { JourPanneau } from "@/components/candidatures/jours-panneau";
import { JAMAIS_VENU } from "@/lib/candidatures/deja-venu-regles";
import { getOngletsForAnnonce, getHabitudes } from "@/lib/candidatures/onglets";
import { lireDisposAnnonce } from "@/lib/candidatures/dispos-annonce";
import { emojiOnglet, sansAccent } from "@/lib/candidatures/onglets-affichage";
import type { BookingStatut } from "@/lib/bookings/types";
import { GENRES } from "@/lib/figurants/types";
import { MensurationsFilterPanel } from "@/components/figurants/mensurations-filter-panel";
import {
  MENSURATION_RANGE_FIELDS,
  MENSURATION_TEXT_FIELDS,
  figurantMatchesMensurationFilters,
  type MensurationFilters,
} from "@/lib/figurants/mensuration-filters";
import { getCurrentProfile, getAccessibleProjetIds, idsOrNone } from "@/lib/auth/session";
import { hasSectionAccess } from "@/lib/auth/sections";
import { getPhotosByFigurantId, getPhotosParCandidature, getPortraitsByFigurantId, getPortraitsParCandidature, pickPortrait } from "@/lib/documents/data";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { computeAge } from "@/lib/documents/fields";
import { aujourdhuiIsoParis, formatDateLong, formatDateShort, formatDayMonth } from "@/lib/format-date";
import { projetNomPublic, type Projet } from "@/lib/projets/types";
import { chargerCartesProjets } from "@/lib/projets/cartes";
import { VisuelProjet, VignetteProjet, fondVisuelProjet } from "@/components/projets/visuel-projet";
import { getAnnonceQuestions, getAnnonceProfils } from "@/lib/annonces/data";
import { emojiProfil } from "@/lib/annonces/profils-types";
import { getAnnonceDates } from "@/lib/annonces/data";
import { getProjetSignaturesOrOwnerNames } from "@/lib/projets/signature";
import { FileText } from "lucide-react";
import { galeriePartenaire } from "@/lib/candidatures/galerie-partenaire";
import { AffichePublier } from "@/components/annonces/affiche-publier";
import { FenetreReglagesAnnonce } from "@/components/annonces/fenetre-reglages-annonce";
import { getQuestionTemplates } from "@/lib/annonces/questions";
import { getAnnoncePhotos } from "@/lib/annonces/moodboard";
import { generateQrCodeDataUrl } from "@/lib/annonces/qrcode";
import { texteDiffusionAnnonce } from "@/lib/annonces/texte-diffusion";
import type { AnnonceAvecProjet } from "@/lib/annonces/types";

export const dynamic = "force-dynamic";

type SearchParams = {
  annonce_id?: string;
  // Venant du Casting (bouton « 📥 Candidatures ») : seulement les annonces de ce projet ; une seule → ouverte directement.
  projet_id?: string;
  onglet_id?: string;
  // Profil recherché (« Couple », « Agent de sécurité »…) : rangée d'onglets au-dessus du classeur.
  profil?: string;
  q?: string;
  myrole?: string;
  genre?: string;
  vehicule?: string;
  age_min?: string;
  age_max?: string;
  question_id?: string;
  question_reponse?: string;
  dispo?: string | string[];
  etiquette?: string | string[];
  ordre?: string;
  vue?: string;
  liens?: string;
  page?: string;
} & MensurationFilters;

// 60 se divise par 2, 3, 4, 5 et 6 : quel que soit le nombre de colonnes de la grille (elle s'adapte à la largeur de
// l'écran), la dernière rangée d'une page pleine est complète. À 30, un écran à 4 colonnes finissait chaque page
// par 2 cartes et un grand vide (remarque de Loïc, 10/12/2026).
const CANDIDATURES_PAR_PAGE = 60;
// Personnes affichées au plus sur la carte.
const CARTE_MAX = 1200;

const GENRE_LABELS: Record<string, string> = { Femme: "Femmes", Homme: "Hommes", "Non-binaire": "Non-binaires" };

const VEHICULES: Record<string, string> = {
  oui: "A un véhicule",
  non: "Sans véhicule",
  voiture: "Voiture",
  velo: "Vélo",
  moto: "Moto",
  scooter: "Scooter",
};

// Statuts qui ne comptent pas comme une place prise dans la journée.
const HORS_JOURNEE: BookingStatut[] = ["annulé", "indisponible"];

function toList(v: string | string[] | undefined): string[] {
  return Array.isArray(v) ? v : v ? [v] : [];
}

type CandidatureRaw = Omit<Row, "portraitUrl">;
type CandidatureWithFilters = CandidatureRaw & {
  message: string | null;
  created_at: string;
  onglet_id: string | null;
  figurants:
    | (CandidatureRaw["figurants"] & {
        genre: string | null;
        date_naissance: string | null;
        a_vehicule: boolean | null;
        vehicule_velo: boolean;
        vehicule_moto: boolean;
        vehicule_scooter: boolean;
        vehicule_voiture: boolean;
        code_postal: string | null;
        taille_cm: number | null;
        poids_kg: number | null;
        pointure: number | null;
        tour_poitrine_cm: number | null;
        tour_taille_cm: number | null;
        tour_hanches_cm: number | null;
        tour_tete_cm: number | null;
        tour_cou_cm: number | null;
        jambes_ext_cm: number | null;
        jambes_int_cm: number | null;
        carrure_cm: number | null;
        veste: string | null;
        pantalon: string | null;
        gant: string | null;
      })
    | null;
};

type BookingJour = {
  id: string;
  figurant_id: string;
  date: string;
  statut: BookingStatut;
  fonction: string | null;
  figurants: { prenom: string; nom: string } | null;
};

// Recherche par prénom, nom ou email, sans tenir compte des accents.
function correspondRecherche(f: { prenom: string; nom: string; email: string | null } | null, q: string) {
  if (!f || !q) return !q;
  const cible = sansAccent(`${f.prenom} ${f.nom} ${f.nom} ${f.prenom} ${f.email ?? ""}`);
  return cible.includes(sansAccent(q));
}

export default async function CandidaturesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const supabase = createAdminClient();
  const profile = await getCurrentProfile();
  if (!profile) redirect("/compte/connexion");
  const accessibleIds = await getAccessibleProjetIds(profile);

  let annoncesQuery = supabase
    .from("annonces")
    .select("id, titre, statut, en_ligne, vip, date_recherchee, lieu, projet_id, casting_role_id, ciblage_lieu, lieu_decor, lieu_decor_lat, lieu_decor_lng, lieu_decor_rayon_km, types_cachet, demande_vehicule, projets(nom, confidentiel, nom_code)")
    .order("created_at", { ascending: false });
  if (accessibleIds !== null) annoncesQuery = annoncesQuery.in("projet_id", idsOrNone(accessibleIds));

  const { data: annonces } = await annoncesQuery.returns<
    {
      id: string;
      titre: string;
      casting_role_id: string | null;
      statut: string;
      en_ligne: boolean | null;
      vip: boolean | null;
      date_recherchee: string | null;
      lieu: string | null;
      projet_id: string;
      ciblage_lieu: boolean;
      lieu_decor: string | null;
      lieu_decor_lat: number | null;
      lieu_decor_lng: number | null;
      lieu_decor_rayon_km: number;
      types_cachet: string[];
      demande_vehicule: boolean;
      projets: { nom: string; confidentiel: boolean; nom_code: string | null } | null;
    }[]
  >();

  // Le client admin contourne la RLS : refuser toute annonce hors périmètre
  // avant d'interroger ses candidatures ou ses autres données.
  if (params.annonce_id && !(annonces ?? []).some((a) => a.id === params.annonce_id)) notFound();

  const annonceIdsAutorises = (annonces ?? []).map((a) => a.id);
  const { data: allCandidatures } = annonceIdsAutorises.length > 0
    ? await fetchAll((from, to) =>
        supabase.from("candidatures")
          .select("id, annonce_id")
          .in("annonce_id", annonceIdsAutorises)
          .order("id")
          .range(from, to)
          .returns<{ id: string; annonce_id: string }[]>()
      )
    : { data: [] as { id: string; annonce_id: string }[] };
  const countByAnnonce = new Map<string, number>();
  for (const c of allCandidatures ?? []) {
    countByAnnonce.set(c.annonce_id, (countByAnnonce.get(c.annonce_id) ?? 0) + 1);
  }

  if (!params.annonce_id) {
    const duProjet = params.projet_id ? (annonces ?? []).filter((a) => a.projet_id === params.projet_id) : null;
    if (duProjet && duProjet.length === 1) redirect(`/candidatures?annonce_id=${duProjet[0].id}`);
    // Annonces et Candidatures fusionnées : la liste des annonces est sur /annonces (chaque annonce s'ouvre sur ses
    // candidatures). Cette liste-ci ne reste que pour un·e assistant·e qui a Candidatures sans Annonces.
    if (hasSectionAccess(profile, "/annonces")) redirect(params.projet_id ? `/annonces?projet_id=${params.projet_id}` : "/annonces");
    const listees = duProjet ?? annonces ?? [];
    return (
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-3xl font-semibold"><FileText size={28} strokeWidth={1.75} />Candidatures</h1>
            <p className="mt-1 text-text-muted">Choisis une annonce pour voir les profils qui ont postulé.</p>
          </div>
          {duProjet && (
            <ButtonLink href="/candidatures" variant="secondary" taille="petit">
              Voir les annonces de tous les projets
            </ButtonLink>
          )}
        </div>

        {listees.length === 0 && (
          <p className="liste-vide text-sm text-text-muted">
            {duProjet ? "Aucune annonce sur ce projet pour l'instant." : "Aucune annonce pour l'instant."}
          </p>
        )}

        {grouperParProjet(listees, (a) => ({ id: a.projet_id, nom: projetNomPublic(a.projets) })).map((g) => (
          <section key={g.projetId ?? "sans-projet"} className="flex flex-col gap-3" aria-label={`Annonces du projet ${g.nom}`}>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b-2 border-border-strong pb-2">
              <h2 className={classeTitreProjet("moyen")}>{g.nom}</h2>
              <span className="text-sm text-text-muted">
                {g.elements.length} annonce{g.elements.length > 1 ? "s" : ""}
              </span>
            </div>
            <div className="flex flex-wrap gap-3">
              {g.elements.map((a) => (
                <Link
                  key={a.id}
                  href={`/candidatures?annonce_id=${a.id}`}
                  className="flex aspect-square w-52 flex-col items-center justify-center gap-2 rounded-2xl border border-border bg-ink px-3 text-center transition-colors hover:border-coral/60"
                >
                  <span className="text-base font-semibold leading-tight">{a.titre}</span>
                  <span className="text-xs text-text-muted">
                    {a.date_recherchee ? formatDateShort(a.date_recherchee) : "Date libre"}
                    {a.lieu ? ` · ${a.lieu}` : ""}
                  </span>
                  <div className="flex gap-1.5">
                    <Badge tone={a.statut === "ouverte" ? "turquoise" : "default"}>{a.statut}</Badge>
                    <Badge>{countByAnnonce.get(a.id) ?? 0} candidat·e{(countByAnnonce.get(a.id) ?? 0) > 1 ? "s" : ""}</Badge>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    );
  }

  const annonceId = params.annonce_id;
  const annonce = (annonces ?? []).find((a) => a.id === annonceId);
  const recherche = (params.q ?? "").trim().slice(0, 80);

  // Toutes les lignes, par paquets de 1000 (voir fetchAll).
  const query = (from: number, to: number) => supabase
    .from("candidatures")
    .select(
      "id, onglet_id, fonction_assignee, cachet_assigne, message, created_at, figurants(id, prenom, nom, ville, email, telephone, compte_myrole, genre, date_naissance, a_vehicule, vehicule_voiture, vehicule_velo, vehicule_moto, vehicule_scooter, code_postal, taille_cm, poids_kg, pointure, tour_poitrine_cm, tour_taille_cm, tour_hanches_cm, tour_tete_cm, tour_cou_cm, jambes_ext_cm, jambes_int_cm, carrure_cm, veste, pantalon, gant), annonces(id, titre, projet_id, projets(nom, confidentiel, nom_code, lieu, signature))"
    )
    .eq("annonce_id", annonceId)
    // Règle de Loïc : une fois envoyée en booking, une candidature ne
    // réapparaît plus jamais dans cette annonce, même s'il lui reste des
    // jours prévus (ils restent comptés et envoyables depuis le panneau
    // "Jours de tournage") ou si le booking est supprimé / déplacé. Marque
    // posée par la base (voir migration 20261007000004). Postuler à une
    // autre annonce crée une nouvelle candidature.
    .is("envoyee_en_booking_le", null)
    .order("created_at", { ascending: false })
    .order("id")
    .range(from, to)
    .returns<CandidatureWithFilters[]>();

  const [annonceQuestions, annonceDates, annonceProfils, { data: profilsLiens }, { data: partenairesLiens }] = await Promise.all([
    getAnnonceQuestions(annonceId),
    getAnnonceDates(annonceId),
    getAnnonceProfils(annonceId),
    fetchAll((from, to) =>
      supabase
        .from("candidature_profils")
        .select("candidature_id, profil_id, candidatures!inner(annonce_id)")
        .eq("candidatures.annonce_id", annonceId)
        .order("candidature_id")
        .order("profil_id")
        .range(from, to)
        .returns<{ candidature_id: string; profil_id: string }[]>()
    ),
    fetchAll((from, to) =>
      supabase
        .from("candidature_partenaires")
        .select("candidature_id, figurants(id, prenom, nom, ville), candidatures!inner(annonce_id)")
        .eq("candidatures.annonce_id", annonceId)
        .order("candidature_id")
        .range(from, to)
        .returns<{ candidature_id: string; figurants: { id: string; prenom: string; nom: string; ville: string | null } | null }[]>()
    ),
  ]);
  const profilsParCandidature = new Map<string, Set<string>>();
  for (const l of profilsLiens ?? []) {
    const set = profilsParCandidature.get(l.candidature_id) ?? new Set<string>();
    set.add(l.profil_id);
    profilsParCandidature.set(l.candidature_id, set);
  }
  const partenaireParCandidature = new Map(
    (partenairesLiens ?? []).filter((l) => l.figurants).map((l) => [l.candidature_id, l.figurants!])
  );
  const profilActif = annonceProfils.find((p) => p.id === params.profil) ?? null;

  const annonceDateIds = annonceDates.map((d) => d.id);
  // Ne garde que des dates de cette annonce : les ids viennent de l'URL.
  const dispoFilter = toList(params.dispo).filter((id) => annonceDateIds.includes(id));
  const ordre: Ordre = ORDRES.some((o) => o.key === params.ordre) ? (params.ordre as Ordre) : "recentes";
  // Vue carte : seulement pour les annonces figurant·es / silhouettes (celles où l'adresse compte).
  const carteDispo = !!annonce && annonce.types_cachet.some((t) => ["Figurant", "Silhouette", "Silhouette parlante"].includes(t));
  const vue = params.vue === "liste" ? "liste" : params.vue === "carte" && carteDispo ? "carte" : "trombi";
  const annonceDatesIso = annonceDates.map((d) => d.date);

  const [
    { data: candidaturesTous, error },
    { data: reponsesMatch },
    { data: disposOui },
    onglets,
    { data: etiquettesRows },
    { data: etiquetteLiens },
    { data: reserveRows },
    { data: bookingsJours },
    { data: journeesBesoins },
    { data: dejaEnvoyees },
  ] = await Promise.all([
    fetchAll(query),
    params.question_id && params.question_reponse
      ? fetchAll((from, to) =>
          supabase
            .from("candidature_reponses")
            .select("candidature_id")
            .eq("annonce_question_id", params.question_id!)
            .eq("reponse", params.question_reponse === "oui")
            .order("candidature_id")
            .range(from, to)
        )
      : Promise.resolve({ data: null as { candidature_id: string }[] | null }),
    // Disponibilités : une entrée par personne, avec la position de ses jours dans annonceDateIds, en un seul appel
    // (voir dispos-annonce.ts) ; avant, une ligne par jour et par personne (83 000 pour 1200 candidatures).
    lireDisposAnnonce(supabase, annonceId, annonceDateIds),
    getOngletsForAnnonce(annonceId),
    annonce
      ? supabase.from("candidature_etiquettes").select("id, nom").eq("projet_id", annonce.projet_id).order("nom")
      : Promise.resolve({ data: [] as { id: string; nom: string }[] }),
    fetchAll((from, to) =>
      supabase
        .from("candidature_etiquette_liens")
        .select("candidature_id, etiquette_id, candidatures!inner(annonce_id)")
        .eq("candidatures.annonce_id", annonceId)
        .order("candidature_id")
        .order("etiquette_id")
        .range(from, to)
        .returns<{ candidature_id: string; etiquette_id: string }[]>()
    ),
    annonce
      ? fetchAll((from, to) =>
          supabase
            .from("reserve_profils")
            .select("id, figurant_id")
            .eq("projet_id", annonce.projet_id)
            .order("id")
            .range(from, to)
            .returns<{ id: string; figurant_id: string }[]>()
        )
      : Promise.resolve({ data: [] as { id: string; figurant_id: string }[] }),
    annonce && annonceDatesIso.length > 0
      ? fetchAll((from, to) =>
          supabase
            .from("bookings")
            .select("id, figurant_id, date, statut, fonction, figurants!bookings_figurant_id_fkey(prenom, nom)")
            .eq("projet_id", annonce.projet_id)
            .in("date", annonceDatesIso)
            .order("id")
            .range(from, to)
            .returns<BookingJour[]>()
        )
      : Promise.resolve({ data: [] as BookingJour[] }),
    annonce && annonceDatesIso.length > 0
      ? supabase
          .from("journees")
          .select("date, journee_besoins(fonction, quantite)")
          .eq("projet_id", annonce.projet_id)
          .in("date", annonceDatesIso)
          .returns<{ date: string; journee_besoins: { fonction: string; quantite: number }[] }[]>()
      : Promise.resolve({ data: [] as { date: string; journee_besoins: { fonction: string; quantite: number }[] }[] }),
    // Recherche : signale aussi les personnes déjà envoyées en booking
    // (elles ne sont plus dans la liste).
    recherche
      ? fetchAll((from, to) =>
          supabase
            .from("candidatures")
            .select("id, figurants(id, prenom, nom, email)")
            .eq("annonce_id", annonceId)
            .not("envoyee_en_booking_le", "is", null)
            .order("id")
            .range(from, to)
            .returns<{ id: string; figurants: { id: string; prenom: string; nom: string; email: string | null } | null }[]>()
        )
      : Promise.resolve({ data: [] as { id: string; figurants: { id: string; prenom: string; nom: string; email: string | null } | null }[] }),
  ]);

  // Une journée est un onglet du classeur : « prévu » = rangé dans l'onglet
  // de cette journée. Personnes déjà dans la journée de booking correspondante
  // (booking sur ce projet à cette date).
  const dateIsoById = new Map(annonceDates.map((d) => [d.id, d.date]));
  const ongletParDate = new Map(onglets.filter((o) => o.annonce_date_id).map((o) => [o.annonce_date_id!, o.id]));
  const dansLaJournee = new Set(
    (bookingsJours ?? [])
      .filter((b) => !HORS_JOURNEE.includes(b.statut))
      .map((b) => `${b.figurant_id}|${b.date}`)
  );
  const estTransfere = (figurantId: string | null | undefined, dateId: string) =>
    !!figurantId && dansLaJournee.has(`${figurantId}|${dateIsoById.get(dateId)}`);

  const datesDispoByCandidature = new Map<string, Set<string>>();
  for (const d of disposOui ?? []) {
    const set = datesDispoByCandidature.get(d.candidature_id) ?? new Set<string>();
    for (const position of d.positions) {
      const dateId = annonceDateIds[position - 1];
      if (dateId) set.add(dateId);
    }
    datesDispoByCandidature.set(d.candidature_id, set);
  }

  // Les profils en réserve (page Bookings) ne sont plus dans la liste.
  const enReserve = new Set((reserveRows ?? []).map((r) => r.figurant_id));
  const candidaturesRaw = (candidaturesTous ?? []).filter((c) => !c.figurants?.id || !enReserve.has(c.figurants.id));
  const reserveesTrouvees = (candidaturesTous ?? []).filter(
    (c) => !!c.figurants?.id && enReserve.has(c.figurants.id) && !!recherche && correspondRecherche(c.figurants, recherche)
  );
  const etiquettes = etiquettesRows ?? [];
  const etiquettesParCandidature = new Map<string, string[]>();
  for (const l of etiquetteLiens ?? []) {
    etiquettesParCandidature.set(l.candidature_id, [...(etiquettesParCandidature.get(l.candidature_id) ?? []), l.etiquette_id]);
  }
  const etiquetteFilter = toList(params.etiquette).filter((id) => etiquettes.some((e) => e.id === id));

  // Onglet affiché : « À trier » par défaut, « tous », ou un onglet de
  // l'annonce. OUT (fixe) : ses candidatures n'apparaissent que là.
  const ongletOutId = onglets.find((o) => o.fixe)?.id ?? null;
  const onglet =
    params.onglet_id === "tous" || onglets.some((o) => o.id === params.onglet_id)
      ? params.onglet_id!
      : "a_trier";
  const dansOnglet = (c: CandidatureWithFilters, o: string) =>
    o === "a_trier" ? c.onglet_id === null : o === "tous" ? c.onglet_id !== ongletOutId : c.onglet_id === o;

  // Filtres d'attributs (tout sauf onglet et dispo).
  let candidatures = candidaturesRaw ?? [];
  if (params.myrole === "oui") candidatures = candidatures.filter((c) => c.figurants?.compte_myrole);
  else if (params.myrole === "non") candidatures = candidatures.filter((c) => !c.figurants?.compte_myrole);
  if (params.genre) candidatures = candidatures.filter((c) => c.figurants?.genre === params.genre);
  if (params.vehicule === "oui") candidatures = candidatures.filter((c) => c.figurants?.a_vehicule);
  else if (params.vehicule === "non") candidatures = candidatures.filter((c) => c.figurants?.a_vehicule === false);
  else if (params.vehicule === "voiture") candidatures = candidatures.filter((c) => c.figurants?.vehicule_voiture);
  else if (params.vehicule === "velo") candidatures = candidatures.filter((c) => c.figurants?.vehicule_velo);
  else if (params.vehicule === "moto") candidatures = candidatures.filter((c) => c.figurants?.vehicule_moto);
  else if (params.vehicule === "scooter") candidatures = candidatures.filter((c) => c.figurants?.vehicule_scooter);
  const ageMin = lireAge(params.age_min);
  const ageMax = lireAge(params.age_max);
  if (ageMin !== null || ageMax !== null) {
    candidatures = candidatures.filter((c) => {
      const age = computeAge(c.figurants?.date_naissance ?? null);
      if (age === null) return false;
      if (ageMin !== null && age < ageMin) return false;
      if (ageMax !== null && age > ageMax) return false;
      return true;
    });
  }
  candidatures = candidatures.filter((c) => figurantMatchesMensurationFilters(c.figurants, params));
  if (reponsesMatch) {
    const matchingIds = new Set(reponsesMatch.map((r) => r.candidature_id));
    candidatures = candidatures.filter((c) => matchingIds.has(c.id));
  }
  // Recherche : aussi par le nom du ou de la partenaire (couple).
  const partenaireCherche = (id: string) => {
    const p = partenaireParCandidature.get(id);
    return p ? { ...p, email: null } : null;
  };
  if (recherche) {
    candidatures = candidatures.filter(
      (c) => correspondRecherche(c.figurants, recherche) || correspondRecherche(partenaireCherche(c.id), recherche)
    );
  }

  // Nombre de dispo par date dans l'onglet affiché (menu « Dispo le »).
  const dispoCountByDate = new Map<string, number>();
  for (const c of candidatures) {
    if (!dansOnglet(c, onglet)) continue;
    for (const dateId of datesDispoByCandidature.get(c.id) ?? []) {
      dispoCountByDate.set(dateId, (dispoCountByDate.get(dateId) ?? 0) + 1);
    }
  }
  const etiquetteCount = new Map<string, number>();
  for (const c of candidatures) {
    if (!dansOnglet(c, onglet)) continue;
    for (const id of etiquettesParCandidature.get(c.id) ?? []) etiquetteCount.set(id, (etiquetteCount.get(id) ?? 0) + 1);
  }
  if (dispoFilter.length > 0) {
    candidatures = candidatures.filter((c) => {
      const dispos = datesDispoByCandidature.get(c.id);
      return dispoFilter.every((id) => dispos?.has(id));
    });
  }
  if (etiquetteFilter.length > 0) {
    candidatures = candidatures.filter((c) => {
      const posees = etiquettesParCandidature.get(c.id);
      return etiquetteFilter.every((id) => posees?.includes(id));
    });
  }

  // Profils recherchés : compte par profil (hors OUT, mêmes filtres), puis seulement le profil choisi. Une candidature
  // peut être dans plusieurs profils (Couple et Agent de sécurité).
  const profilCounts = new Map<string, number>();
  let profilTousCount = 0;
  for (const c of candidatures) {
    if (!dansOnglet(c, "tous")) continue;
    profilTousCount += 1;
    for (const id of profilsParCandidature.get(c.id) ?? []) profilCounts.set(id, (profilCounts.get(id) ?? 0) + 1);
  }
  if (profilActif) candidatures = candidatures.filter((c) => profilsParCandidature.get(c.id)?.has(profilActif.id));

  // Compte par onglet avec les mêmes filtres : chaque onglet annonce le
  // nombre qu'on obtiendra en cliquant dessus.
  const tabCounts: Record<string, number> = {
    a_trier: candidatures.filter((c) => dansOnglet(c, "a_trier")).length,
    tous: candidatures.filter((c) => dansOnglet(c, "tous")).length,
  };
  for (const o of onglets) tabCounts[o.id] = candidatures.filter((c) => c.onglet_id === o.id).length;

  candidatures = candidatures.filter((c) => dansOnglet(c, onglet));

  // Recherche : les personnes trouvées dans un autre onglet, pour ne pas les
  // croire absentes.
  const nomOnglet = (id: string | null) => {
    if (id === null) return "📥 À trier";
    const o = onglets.find((x) => x.id === id);
    return o ? `${emojiOnglet(o)} ${o.nom}` : "autre onglet";
  };
  const ailleurs = recherche
    ? (candidaturesRaw ?? [])
        .filter((c) => correspondRecherche(c.figurants, recherche) && !dansOnglet(c, onglet))
        .slice(0, 12)
        .map((c) => ({
          id: c.id,
          nom: nomComplet(c.figurants),
          onglet: nomOnglet(c.onglet_id),
          href: `/candidatures?${new URLSearchParams({ annonce_id: annonceId, onglet_id: c.onglet_id ?? "a_trier", q: recherche })}`,
        }))
    : [];
  const envoyeesTrouvees = (dejaEnvoyees ?? []).filter((c) => correspondRecherche(c.figurants, recherche)).slice(0, 8);

  const tournagesTous =
    ordre === "habitues"
      ? await getHabitudes(
          candidatures.map((c) => c.figurants?.id).filter((id): id is string => !!id),
          accessibleIds
        )
      : null;
  const ageOf = (c: CandidatureWithFilters) => computeAge(c.figurants?.date_naissance ?? null);
  const tournagesOf = (c: CandidatureWithFilters) => (c.figurants ? (tournagesTous?.get(c.figurants.id)?.tournages ?? 0) : 0);
  const recentFirst = (a: CandidatureWithFilters, b: CandidatureWithFilters) => b.created_at.localeCompare(a.created_at);
  // Âge inconnu toujours en fin de liste, dans les deux sens.
  const compareOrdre = (a: CandidatureWithFilters, b: CandidatureWithFilters): number => {
    if (ordre === "anciennes") return a.created_at.localeCompare(b.created_at);
    if (ordre === "nom") return comparerNoms(a.figurants, b.figurants);
    if (ordre === "age_asc" || ordre === "age_desc") {
      const ageA = ageOf(a);
      const ageB = ageOf(b);
      if (ageA === null || ageB === null) return (ageA === null ? 1 : 0) - (ageB === null ? 1 : 0);
      return ordre === "age_asc" ? ageA - ageB : ageB - ageA;
    }
    if (ordre === "habitues") return tournagesOf(b) - tournagesOf(a) || recentFirst(a, b);
    return recentFirst(a, b);
  };
  candidatures = [...candidatures].sort(compareOrdre);

  // Pagination — appliquée AVANT les lookups coûteux ci-dessous (photos,
  // réponses) pour ne jamais générer d'URL signées pour des centaines de
  // candidatures qui ne seront pas affichées sur cette page.
  // La carte montre toutes les personnes de l'onglet d'un coup (sans pages ni photos : le tri rapide les charge à l'ouverture).
  const totalPages = vue === "carte" ? 1 : Math.max(1, Math.ceil(candidatures.length / CANDIDATURES_PAR_PAGE));
  const page = Math.min(totalPages, Math.max(1, Number(params.page) || 1));
  const pageCandidatures =
    vue === "carte"
      ? candidatures.slice(0, CARTE_MAX)
      : candidatures.slice((page - 1) * CANDIDATURES_PAR_PAGE, page * CANDIDATURES_PAR_PAGE);

  // Photos de la candidature (envoyées ou reprises pour cette annonce),
  // sinon celles du compte pour les candidatures d'avant.
  const [portraitByFigurant, photosParCandidature] = await Promise.all([
    getPhotosByFigurantId(vue === "carte" ? [] : pageCandidatures.map((c) => c.figurants?.id).filter((id): id is string => !!id)),
    getPhotosParCandidature(vue === "carte" ? [] : pageCandidatures.map((c) => c.id)),
  ]);
  const photosDe = (c: (typeof pageCandidatures)[number]) =>
    photosParCandidature.get(c.id) ?? (c.figurants ? portraitByFigurant.get(c.figurants.id) : undefined);
  const sansDoublon = <T extends { id: string }>(photos: T[]) => Array.from(new Map(photos.map((p) => [p.id, p])).values());

  const candidatureIds = pageCandidatures.map((c) => c.id);
  const [{ data: reponsesRaw }, tournagesPage] = await Promise.all([
    candidatureIds.length > 0
      ? supabase
          .from("candidature_reponses")
          .select("candidature_id, reponse, precision_texte, annonce_questions(label)")
          .in("candidature_id", candidatureIds)
          .returns<{ candidature_id: string; reponse: boolean | null; precision_texte: string | null; annonce_questions: { label: string } | null }[]>()
      : Promise.resolve({ data: [] as { candidature_id: string; reponse: boolean | null; precision_texte: string | null; annonce_questions: { label: string } | null }[] }),
    tournagesTous ??
      getHabitudes(pageCandidatures.map((c) => c.figurants?.id).filter((id): id is string => !!id), accessibleIds),
  ]);

  // Ciblage par lieu (option de l'annonce) : alerte pour les personnes au-delà du rayon autour du décor. Les adresses
  // pas encore localisées le sont ici, une fois pour toutes (puis relues en base).
  const alertesDistance = new Map<string, AlerteDistance>();
  const decor = pointValide(annonce?.lieu_decor_lat, annonce?.lieu_decor_lng);
  const ciblage = !!annonce?.ciblage_lieu && !!decor;
  // Position des adresses : pour les alertes (ciblage) et pour la carte.
  const geoCandidatures: Record<string, { lat: number | null; lng: number | null; aLocaliser: boolean }> = {};
  if (ciblage || vue === "carte") {
    const figurantIds = Array.from(new Set(pageCandidatures.map((c) => c.figurants?.id).filter((id): id is string => !!id)));
    if (figurantIds.length > 0) {
      // Par paquets de 150 : une requête avec mille identifiants est trop longue pour la base (et échouait en silence).
      const geoRows: { data: ProfilGeo[] } = { data: [] };
      for (let i = 0; i < figurantIds.length; i += 150) {
        const { data } = await supabase.from("figurants").select(COLONNES_GEO).in("id", figurantIds.slice(i, i + 150)).returns<ProfilGeo[]>();
        geoRows.data.push(...(data ?? []));
      }
      // Avec le ciblage, les adresses manquantes sont localisées ici (un lot) ; la carte complète le reste au fur et à mesure.
      const profils = ciblage ? (await localiserProfils(supabase, geoRows.data)).profils : geoRows.data;
      const geoParId = new Map(profils.map((p) => [p.id, p]));
      for (const c of pageCandidatures) {
        const g = c.figurants ? geoParId.get(c.figurants.id) : undefined;
        if (ciblage && decor && annonce) {
          const alerte = g ? alerteDistance(decor, annonce.lieu_decor_rayon_km, pointDuProfil(g)) : null;
          if (alerte) alertesDistance.set(c.id, alerte);
        }
        if (vue === "carte") {
          // Fiche non lue : à localiser par la carte (jamais « sans adresse » par défaut).
          const aLocaliser = !g || !geoAJour(g);
          geoCandidatures[c.id] = { lat: aLocaliser || !g ? null : g.lat, lng: aLocaliser || !g ? null : g.lng, aLocaliser };
        }
      }
    }
  }

  // Couple : le ou la partenaire (sa fiche, son portrait) sur la carte de la candidature.
  const partenairesPage = pageCandidatures.map((c) => partenaireParCandidature.get(c.id)).filter((p): p is NonNullable<typeof p> => !!p);
  // Toutes ses photos (pas seulement le portrait) : « 📷 Ses photos » sur la carte (demande de Loïc, 06/12/2026).
  const photosPartenaires =
    vue !== "carte" && partenairesPage.length > 0
      ? await getPhotosByFigurantId(partenairesPage.map((p) => p.id))
      : (new Map() as Awaited<ReturnType<typeof getPhotosByFigurantId>>);

  const summaries: Record<string, CandidatureSummary> = {};
  for (const c of pageCandidatures) {
    const partenaire = partenaireParCandidature.get(c.id);
    summaries[c.id] = {
      profils: annonceProfils
        .filter((p) => profilsParCandidature.get(c.id)?.has(p.id))
        .map((p) => `${emojiProfil(p)} ${p.nom}`),
      partenaire: partenaire
        ? {
            id: partenaire.id,
            nom: nomComplet(partenaire),
            prenom: partenaire.prenom,
            nomFamille: partenaire.nom,
            ville: partenaire.ville,
            portraitUrl: pickPortrait(photosPartenaires.get(partenaire.id), annonce?.projet_id)?.url ?? null,
            photos: galeriePartenaire(photosPartenaires.get(partenaire.id), annonce?.projet_id),
          }
        : null,
      alerteDistance: alertesDistance.get(c.id) ?? null,
      questions: [],
      message: c.message,
      age: ageOf(c),
      habitude: (c.figurants && tournagesPage.get(c.figurants.id)) || JAMAIS_VENU,
      // Vue Carte : les jours ne sont pas envoyés pour tout le monde (80 par personne), la fenêtre « Envoyer en booking »
      // les charge à l'ouverture pour la sélection (getJoursDesCandidatures).
      jours: vue === "carte" ? [] : annonceDates.filter((d) => ongletParDate.has(d.id)).map((d) => ({
        id: d.id,
        date: d.date,
        disponible: datesDispoByCandidature.get(c.id)?.has(d.id) ?? false,
        prevu: !!c.onglet_id && c.onglet_id === ongletParDate.get(d.id),
        dansLaJournee: estTransfere(c.figurants?.id, d.id),
      })),
    };
  }
  for (const r of reponsesRaw ?? []) {
    const entry = summaries[r.candidature_id];
    if (!r.annonce_questions || !entry) continue;
    entry.questions.push({ label: r.annonce_questions.label, reponse: r.reponse, precision: r.precision_texte });
  }

  const signatureByProjet = await getProjetSignaturesOrOwnerNames(
    supabase,
    pageCandidatures.map((c) => c.annonces?.projet_id).filter((id): id is string => !!id)
  );
  // Vue carte : seulement le portrait de chaque personne (pas toutes ses photos) : celui envoyé avec la candidature,
  // à défaut celui de sa fiche.
  const [portraitsCandidature, portraitsFiche] =
    vue === "carte"
      ? await Promise.all([
          getPortraitsParCandidature(pageCandidatures.map((c) => c.id)),
          getPortraitsByFigurantId(pageCandidatures.map((c) => c.figurants?.id).filter((id): id is string => !!id)),
        ])
      : [new Map<string, string>(), new Map<string, string>()];
  const pagedRows: Row[] = pageCandidatures.map((c) => ({
    ...c,
    // La signature calibrée sur le projet prime ; sans elle, le nom de la
    // cheffe propriétaire — jamais une formule générique.
    annonces: c.annonces
      ? {
          ...c.annonces,
          projets: c.annonces.projets
            ? {
                ...c.annonces.projets,
                signature: c.annonces.projets.signature || signatureByProjet.get(c.annonces.projet_id) || "",
              }
            : c.annonces.projets,
        }
      : c.annonces,
    portraitUrl: vue === "carte" ? (portraitsCandidature.get(c.id) ?? (c.figurants ? (portraitsFiche.get(c.figurants.id) ?? null) : null)) : (pickPortrait(photosDe(c))?.url ?? null),
    photos: photosDe(c) ?? [],
    // « 📷 Ses photos » sur chaque carte (demande de Loïc, 07/12/2026) : celles envoyées avec la candidature + toutes
    // celles de sa fiche, sans doublon (ni les photos d'essayage d'autres projets).
    galerie: vue === "carte" ? [] : galeriePartenaire(sansDoublon([...(photosParCandidature.get(c.id) ?? []), ...(c.figurants ? (portraitByFigurant.get(c.figurants.id) ?? []) : [])]), c.annonces?.projet_id, { vehicule: annonce?.demande_vehicule === true }),
  }));

  // Adresse de la page avec quelques paramètres changés (les autres
  // filtres sont gardés) ; revient toujours à la première page.
  function hrefAvec(maj: Record<string, string | string[] | null>) {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (k === "page" || k in maj) continue;
      for (const x of toList(v as string | string[] | undefined)) if (x) sp.append(k, x);
    }
    for (const [k, v] of Object.entries(maj)) for (const x of toList(v ?? undefined)) sp.append(k, x);
    return `/candidatures?${sp.toString()}`;
  }
  const pageHref = (p: number) => {
    const href = hrefAvec({});
    return p > 1 ? `${href}&page=${p}` : href;
  };

  // Panneau d'envoi en booking : par date, la journée telle qu'elle est dans
  // Bookings (besoins, présent·es) ; « rangés » = profils de l'onglet de cette
  // journée, encore dans Candidatures.
  const besoinsParDate = new Map((journeesBesoins ?? []).map((j) => [j.date, j.journee_besoins]));
  const jours: JourPanneau[] = annonceDates.map((d) => {
    const bookings = (bookingsJours ?? []).filter((b) => b.date === d.date && !HORS_JOURNEE.includes(b.statut));
    const besoins = besoinsParDate.get(d.date) ?? [];
    const total = besoins.reduce((s, b) => s + b.quantite, 0);
    const ongletJour = ongletParDate.get(d.id);
    return {
      id: d.id,
      date: d.date,
      besoin: total > 0 ? total : null,
      dansLaJournee: bookings.length,
      fonctions: besoins.map((b) => ({
        fonction: b.fonction,
        besoin: b.quantite,
        places: bookings.filter((x) => sansAccent(x.fonction ?? "") === sansAccent(b.fonction)).length,
      })),
      rangees: ongletJour ? (candidaturesRaw ?? []).filter((c) => c.onglet_id === ongletJour).length : 0,
      bookingHref: annonce ? `/bookings/documents?projet_id=${annonce.projet_id}&date=${d.date}` : "/bookings",
    };
  });

  const projetOption = annonce ? [{ id: annonce.projet_id, nom: annonce.projets?.nom ?? "" }] : [];

  // Onglets du classeur : À trier, les onglets de rangement, Tous, OUT.
  const ongletOut = onglets.find((o) => o.fixe);
  // « renommable » : onglet créé sur cette annonce (ni commun, ni journée, ni OUT) ; il se renomme dans l'onglet même.
  const tabs: { key: string; label: string; renommable?: { nom: string; emoji: string } }[] = [
    { key: "a_trier", label: "📥 À trier" },
    ...onglets
      .filter((o) => !o.fixe)
      .map((o) => ({
        key: o.id,
        label: `${emojiOnglet(o)} ${o.nom}`,
        renommable: o.annonce_id && !o.annonce_date_id ? { nom: o.nom, emoji: emojiOnglet(o) } : undefined,
      })),
    { key: "tous", label: "👥 Tous" },
    ...(ongletOut ? [{ key: ongletOut.id, label: `🚫 ${ongletOut.nom}` }] : []),
  ];

  // Filtres actifs, chacun retirable d'un clic.
  const labelDate = (id: string) => formatDayMonth(dateIsoById.get(id) ?? "");
  const ageLabel =
    ageMin !== null && ageMax !== null
      ? `${ageMin}–${ageMax} ans`
      : ageMin !== null
        ? `${ageMin} ans et +`
        : ageMax !== null
          ? `Jusqu'à ${ageMax} ans`
          : null;
  const question = annonceQuestions.find((q) => q.id === params.question_id);
  const actifs: { label: string; href: string }[] = [
    ...(recherche ? [{ label: `« ${recherche} »`, href: hrefAvec({ q: null }) }] : []),
    ...(params.genre ? [{ label: GENRE_LABELS[params.genre] ?? params.genre, href: hrefAvec({ genre: null }) }] : []),
    ...(ageLabel ? [{ label: ageLabel, href: hrefAvec({ age_min: null, age_max: null }) }] : []),
    ...dispoFilter.map((id) => ({
      label: `Dispo le ${labelDate(id)}`,
      href: hrefAvec({ dispo: dispoFilter.filter((x) => x !== id) }),
    })),
    ...etiquetteFilter.map((id) => ({
      label: `🏷️ ${etiquettes.find((e) => e.id === id)?.nom ?? ""}`,
      href: hrefAvec({ etiquette: etiquetteFilter.filter((x) => x !== id) }),
    })),
    ...(question
      ? [{ label: `${question.label} : ${params.question_reponse ?? "oui"}`, href: hrefAvec({ question_id: null, question_reponse: null }) }]
      : []),
    ...(params.myrole
      ? [{ label: params.myrole === "oui" ? "Avec compte Myrole" : "Sans compte Myrole", href: hrefAvec({ myrole: null }) }]
      : []),
    ...(params.vehicule && VEHICULES[params.vehicule]
      ? [{ label: VEHICULES[params.vehicule], href: hrefAvec({ vehicule: null }) }]
      : []),
    ...(params.code_postal ? [{ label: `CP ${params.code_postal}`, href: hrefAvec({ code_postal: null }) }] : []),
    ...MENSURATION_TEXT_FIELDS.filter((f) => params[f.key]).map((f) => ({
      label: `${f.label} ${params[f.key]}`,
      href: hrefAvec({ [f.key]: null }),
    })),
    ...MENSURATION_RANGE_FIELDS.filter((f) => params[`${f.key}_min`] || params[`${f.key}_max`]).map((f) => ({
      label: `${f.label} ${params[`${f.key}_min`] || "…"}–${params[`${f.key}_max`] || "…"}`,
      href: hrefAvec({ [`${f.key}_min`]: null, [`${f.key}_max`]: null }),
    })),
  ];
  const toutEffacer = `/candidatures?${new URLSearchParams({
    annonce_id: annonceId,
    ...(onglet !== "a_trier" ? { onglet_id: onglet } : {}),
    ...(ordre !== "recentes" ? { ordre } : {}),
    ...(vue !== "trombi" ? { vue } : {}),
  })}`;
  const plusActifs = [
    params.myrole,
    params.vehicule,
    params.code_postal,
    ...MENSURATION_TEXT_FIELDS.map((f) => params[f.key]),
    ...MENSURATION_RANGE_FIELDS.map((f) => params[`${f.key}_min`] || params[`${f.key}_max`]),
  ].filter(Boolean).length;

  // « Plus de filtres » : formulaire classique, les autres filtres suivent
  // en champs cachés.
  const cachesPlus = Object.entries(params).flatMap(([k, v]) =>
    [
      "myrole",
      "vehicule",
      "page",
      "code_postal",
      ...MENSURATION_TEXT_FIELDS.map((f) => f.key),
      ...MENSURATION_RANGE_FIELDS.flatMap((f) => [`${f.key}_min`, `${f.key}_max`]),
    ].includes(k)
      ? []
      : toList(v as string | string[] | undefined).map((x, i) => <input key={`${k}-${i}`} type="hidden" name={k} value={x} />)
  );
  const plus = (
    <form method="get" className="grid grid-cols-2 gap-3 rounded-2xl border border-border bg-ink-raised p-3 md:grid-cols-4">
      {cachesPlus}
      <Select name="myrole" defaultValue={params.myrole ?? ""}>
        <option value="">Myrole (tous)</option>
        <option value="oui">Avec compte Myrole</option>
        <option value="non">Sans compte Myrole</option>
      </Select>
      <Select name="vehicule" defaultValue={params.vehicule ?? ""}>
        <option value="">Véhicule (tous)</option>
        {Object.entries(VEHICULES).map(([v, label]) => (
          <option key={v} value={v}>
            {label}
          </option>
        ))}
      </Select>
      <MensurationsFilterPanel defaultValues={params} />
      <Button type="submit" className="col-span-2 md:col-span-1">
        Appliquer
      </Button>
    </form>
  );

  // Proposition A (fusion Annonces + Candidatures) : l'annonce s'ouvre sur ses candidatures ; son détail est un bandeau
  // replié juste en dessous, « ✏️ Modifier l'annonce » ouvre le formulaire dans une fenêtre.
  const accesAnnonce = hasSectionAccess(profile, "/annonces");
  const [{ data: annonceComplete }, { data: projetsChoix }, origine] = annonce && accesAnnonce
    ? await Promise.all([
        supabase.from("annonces").select("*, projets(nom, confidentiel, nom_code)").eq("id", annonce.id).single<AnnonceAvecProjet>(),
        supabase.from("projets").select("id, nom").in("id", accessibleIds === null ? [annonce.projet_id] : idsOrNone(accessibleIds)).order("nom"),
        getSiteOrigin(),
      ])
    : [{ data: null }, { data: [] as { id: string; nom: string }[] }, ""];
  const lienPublic = annonceComplete ? `${origine}/postuler/${annonceComplete.public_token}` : null;
  // Affiche et QR code directement dans le détail de l'annonce (10/12/2026) : plus besoin d'ouvrir la page de l'annonce.
  const [qrCodeAnnonce, modelesQuestions, moodboardPhotos] = annonceComplete && lienPublic
    ? await Promise.all([
        generateQrCodeDataUrl(lienPublic),
        getQuestionTemplates(annonceComplete.id),
        getAnnoncePhotos(supabase, annonceComplete.id),
      ])
    : [null, [], []];
  const texteDiffusion = annonceComplete && lienPublic ? texteDiffusionAnnonce(annonceComplete, lienPublic) : "";
  // En-tête (10/12/2026) : l'image du projet, le titre, l'état et les candidatures à trier, comme les fiches projet et profil.
  const { data: projetAnnonce } = annonce
    ? await supabase.from("projets").select("*").eq("id", annonce.projet_id).maybeSingle<Projet>()
    : { data: null };
  const [carteProjet] = projetAnnonce ? await chargerCartesProjets(supabase, [projetAnnonce], aujourdhuiIsoParis(), { chiffres: false }) : [];
  const nomProjetAnnonce = annonce ? projetNomPublic(annonce.projets) || "Sans projet" : "";
  const aTrierEnTout = candidaturesRaw.filter((c) => c.onglet_id === null).length;
  const PASTILLE_ENTETE = "whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold";
  const entete = annonce ? (
    <div className="flex flex-col gap-3">
      <BackLink href={accesAnnonce ? "/annonces" : "/candidatures"} label="Toutes les annonces" />
      <header className="carte-cascade grid overflow-hidden rounded-2xl border-2 border-border-strong bg-ink shadow-sm md:grid-cols-[minmax(0,200px)_minmax(0,1fr)]">
        <div
          className="relative hidden min-h-[132px] overflow-hidden md:block"
          style={{ backgroundColor: fondVisuelProjet(nomProjetAnnonce, carteProjet?.image ?? null, carteProjet?.couleur ?? null) }}
          aria-hidden
        >
          <VisuelProjet nom={nomProjetAnnonce} image={carteProjet?.image ?? null} sizes="200px" initiales="moyen" />
        </div>
        <div className="flex min-w-0 flex-wrap items-start justify-between gap-x-4 gap-y-3 p-4 md:p-5">
          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <VignetteProjet
                nom={nomProjetAnnonce}
                image={carteProjet?.image ?? null}
                couleur={carteProjet?.couleur ?? null}
                className="h-8 w-8 md:hidden"
              />
              <p className="text-sm font-bold uppercase tracking-wide text-text">{nomProjetAnnonce}</p>
              <span className={cn(PASTILLE_ENTETE, annonce.statut === "ouverte" ? "bg-turquoise text-white" : "bg-ink-raised-2 text-text")}>
                {annonce.statut === "ouverte" ? "Ouverte" : "Fermée"}
              </span>
              {annonce.en_ligne === false && <span className={cn(PASTILLE_ENTETE, "bg-[#fde047] text-[#3f2d00]")}>🙈 Masquée</span>}
              {annonce.vip && <span className={cn(PASTILLE_ENTETE, "border border-text bg-ink text-text")}>⭐ VIP · lien seulement</span>}
            </div>
            <h1 className="min-w-0 break-words text-3xl font-bold leading-tight text-text">{annonce.titre}</h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-text">
              <span className="flex items-baseline gap-1.5">
                <strong className={cn("text-2xl font-bold leading-none tabular-nums", candidaturesRaw.length === 0 && "text-text-muted")}>
                  {candidaturesRaw.length}
                </strong>
                candidature{candidaturesRaw.length > 1 ? "s" : ""}
              </span>
              {aTrierEnTout > 0 ? (
                <span className={cn(PASTILLE_ENTETE, "bg-coral text-ink")}>📥 {aTrierEnTout} à trier</span>
              ) : (
                candidaturesRaw.length > 0 && <span className="text-xs text-text-muted">tout est trié</span>
              )}
              {annonce.lieu && <span>📍 {annonce.lieu}</span>}
              {annonceDates.length > 0 && <span>🗓️ {annonceDates.map((d) => formatDayMonth(d.date)).join(", ")}</span>}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {annonceComplete && <ModifierAnnonceFenetre annonce={annonceComplete} projets={projetsChoix ?? []} />}
            {hasSectionAccess(profile, "/casting") && (
              <form action={setCurrentProjet.bind(null, annonce.projet_id, "/casting")}>
                <Button type="submit" variant="secondary">
                  🎬 Casting
                </Button>
              </form>
            )}
            <form action={setCurrentProjet.bind(null, annonce.projet_id, "/bookings")}>
              <Button type="submit" variant="secondary">
                📋 Bookings
              </Button>
            </form>
          </div>
        </div>
      </header>
      {annonceComplete && (
        <details className="group rounded-2xl border-2 border-border-strong bg-ink shadow-sm">
          <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm">
            <span className="font-semibold text-text">
              <span className="inline-block transition-transform group-open:rotate-90">▸</span> 📄 Détail de l&apos;annonce
            </span>
            <span className="text-text-muted">
              lien public, affiche, QR code{annonceComplete.description ? ", description" : ""}
              {annonceProfils.length > 0 ? `, ${annonceProfils.length} profil${annonceProfils.length > 1 ? "s" : ""} recherché${annonceProfils.length > 1 ? "s" : ""}` : ""}
              {annonceQuestions.length > 0 ? `, ${annonceQuestions.length} question${annonceQuestions.length > 1 ? "s" : ""}` : ""}
              {annonceDates.length > 0 ? `, ${annonceDates.length} date${annonceDates.length > 1 ? "s" : ""}` : ""}
            </span>
          </summary>
          <div className="grid gap-4 border-t border-border px-4 py-3 text-sm md:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <p className="font-semibold">📣 Lien public à diffuser</p>
                {lienPublic && <CopyLink url={lienPublic} />}
              </div>
              {qrCodeAnnonce && (
                <div className="flex flex-wrap items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element -- data URL générée côté serveur, pas une image optimisable */}
                  <img src={qrCodeAnnonce} alt="QR code vers l'annonce" width={72} height={72} className="rounded-lg" />
                  <a
                    href={qrCodeAnnonce}
                    download={`qr-${annonceComplete.id}.png`}
                    className="rounded-full border-2 border-border-strong px-4 py-1.5 text-sm font-semibold text-text hover:border-text"
                  >
                    Télécharger le QR code
                  </a>
                </div>
              )}
              <AffichePublier annonceId={annonceComplete.id} titre={annonceComplete.titre} texte={texteDiffusion} />
              {annonceComplete.description && (
                <div className="flex flex-col gap-1">
                  <p className="font-semibold">Description</p>
                  <p className="max-h-40 overflow-y-auto whitespace-pre-wrap text-text-muted">{annonceComplete.description}</p>
                </div>
              )}
            </div>
            <div className="flex flex-col gap-3">
              {annonceProfils.length > 0 && (
                <div>
                  <p className="font-semibold">Profils recherchés</p>
                  <p className="text-text-muted">{annonceProfils.map((p) => `${emojiProfil(p)} ${p.nom}`).join(" · ")}</p>
                </div>
              )}
              {annonceQuestions.length > 0 && (
                <div>
                  <p className="font-semibold">Questions</p>
                  <ul className="list-inside list-disc text-text-muted">
                    {annonceQuestions.map((q) => (
                      <li key={q.id}>{q.label}</li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <FenetreReglagesAnnonce
                  annonceId={annonceComplete.id}
                  questions={annonceQuestions}
                  templates={modelesQuestions}
                  dates={annonceDates}
                  disposParCalendrier={annonceComplete.dispos_par_calendrier}
                  photos={moodboardPhotos}
                  profils={annonceProfils}
                />
                <ButtonLink href={`/annonces/${annonce.id}`} variant="ghost" taille="petit">
                  Rôle lié, supprimer l&apos;annonce →
                </ButtonLink>
              </div>
            </div>
          </div>
        </details>
      )}
    </div>
  ) : null;
  // Onglet d'une journée ouvert : rappel de la journée de booking.
  const ongletActif = onglets.find((o) => o.id === onglet);
  const jourActif = ongletActif?.annonce_date_id ? jours.find((j) => j.id === ongletActif.annonce_date_id) : null;
  const bandeau = jourActif && (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-ink-raised px-4 py-2.5 text-sm">
      <span>
        📅 <b>{formatDateLong(jourActif.date)}</b> · {jourActif.dansLaJournee}
        {jourActif.besoin !== null && ` / ${jourActif.besoin}`} en booking
        {jourActif.besoin !== null && jourActif.dansLaJournee < jourActif.besoin && (
          <span className="text-text-muted"> (il en manque {jourActif.besoin - jourActif.dansLaJournee})</span>
        )}
      </span>
      <ButtonLink variant="ghost" taille="petit" href={jourActif.bookingHref}>
        Voir la journée dans Bookings →
      </ButtonLink>
    </div>
  );

  const barreFiltres = (
    <FiltresCandidatures
      genres={GENRES.map((g) => ({ value: g, label: GENRE_LABELS[g] ?? g }))}
      dates={annonceDates.map((d) => ({
        id: d.id,
        label: `${formatDayMonth(d.date)} (${dispoCountByDate.get(d.id) ?? 0})`,
      }))}
      questions={annonceQuestions.filter((q) => !q.ouverte).map((q) => ({ id: q.id, label: q.label }))}
      etiquettes={etiquettes.map((e) => ({ id: e.id, label: `${e.nom} (${etiquetteCount.get(e.id) ?? 0})` }))}
      plusActifs={plusActifs}
      plus={plus}
      carteDisponible={carteDispo}
    />
  );
  const pucesFiltres = actifs.length > 0 && (
    <div className="flex flex-wrap items-center gap-1.5">
      {actifs.map((a) => (
        <Link
          key={a.label}
          href={a.href}
          scroll={false}
          className="flex items-center gap-1 rounded-full border border-coral/50 bg-coral/10 px-2.5 py-1 text-xs font-medium text-coral hover:border-coral"
          aria-label={`Retirer le filtre ${a.label}`}
        >
          {a.label} <span aria-hidden>×</span>
        </Link>
      ))}
      <ButtonLink variant="ghost" taille="petit" className="ml-1" href={toutEffacer} scroll={false}>
        Tout effacer
      </ButtonLink>
      <span className="ml-auto text-xs text-text-muted">
        {candidatures.length} profil{candidatures.length > 1 ? "s" : ""}
      </span>
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      <TitreOnglet titre={titrePage("Candidatures", annonce?.titre)} />
      {entete}
      {bandeau}

      {/* Profils recherchés : une rangée au-dessus du classeur (le tri par onglet se fait dans chaque profil). */}
      {annonceProfils.length > 0 && (
        <nav aria-label="Profils recherchés" className="flex flex-wrap items-center gap-2">
          {[
            { key: null as string | null, label: "Tous les profils", n: profilTousCount },
            ...annonceProfils.map((p) => ({ key: p.id as string | null, label: `${emojiProfil(p)} ${p.nom}`, n: profilCounts.get(p.id) ?? 0 })),
          ].map((t) => {
            const actif = (profilActif?.id ?? null) === t.key;
            return (
              <Link
                key={t.key ?? "tous"}
                href={hrefAvec({ profil: t.key })}
                aria-current={actif ? "page" : undefined}
                scroll={false}
                className={cn(
                  "flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-semibold transition-colors",
                  actif ? "border-coral bg-coral text-ink" : "border-border-strong text-text hover:border-coral/60"
                )}
              >
                {t.label}
                <span className={cn("rounded-full px-1.5 py-0.5 text-[11px] tabular-nums", actif ? "bg-ink/20" : "bg-ink-raised-2")}>
                  {t.n}
                </span>
              </Link>
            );
          })}
        </nav>
      )}

      {/* Classeur : une étape du tri par onglet. */}
      <nav aria-label="Étapes du tri" className="flex flex-wrap items-end gap-1 border-b-2 border-border">
        {tabs.map((t) => {
          const actif = onglet === t.key;
          const href = hrefAvec({ onglet_id: t.key === "a_trier" ? null : t.key });
          const couleur = actif
            ? "border-border border-b-ink bg-ink text-text"
            : "border-transparent text-text-muted hover:bg-ink-raised hover:text-text";
          const compteur = (
            <span className={cn("rounded-full px-1.5 py-0.5 text-[11px] tabular-nums", actif ? "bg-coral/15 text-coral" : "bg-ink-raised-2")}>
              <CompteurAnime n={tabCounts[t.key] ?? 0} />
            </span>
          );
          if (t.renommable) {
            return (
              <OngletRenommable
                key={t.key}
                ongletId={t.key}
                nom={t.renommable.nom}
                emoji={t.renommable.emoji}
                href={href}
                actif={actif}
                classeCouleur={couleur}
              >
                {compteur}
              </OngletRenommable>
            );
          }
          return (
            <Link
              key={t.key}
              href={href}
              aria-current={actif ? "page" : undefined}
              scroll={false}
              className={cn("-mb-0.5 flex items-center gap-1.5 rounded-t-xl border-2 px-3.5 py-2 text-sm font-medium transition-colors", couleur)}
            >
              {t.label}
              {compteur}
            </Link>
          );
        })}
        <NouvelOnglet annonceId={annonceId} hrefOnglet={hrefAvec({ onglet_id: "__ONGLET__" })} />
      </nav>

      {barreFiltres}

      {pucesFiltres}

      {(ailleurs.length > 0 || envoyeesTrouvees.length > 0 || reserveesTrouvees.length > 0) && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-yellow/40 bg-yellow/10 px-3 py-2 text-xs">
          <span className="font-medium">Aussi trouvé ailleurs :</span>
          {ailleurs.map((a) => (
            <Link key={a.id} href={a.href} className="font-medium text-coral hover:underline">
              {a.nom} → {a.onglet}
            </Link>
          ))}
          {envoyeesTrouvees.map((c) => c.figurants && annonce ? (
            <ReprendreJours key={c.id} projetId={annonce.projet_id} jours={jours} personne={{
              id: c.id,
              nom: nomComplet(c.figurants),
              jours: construireJoursReprise(
                annonceDates,
                datesDispoByCandidature.get(c.id) ?? new Set(),
                new Set(annonceDates.filter((d) => estTransfere(c.figurants?.id, d.id)).map((d) => d.date))
              ),
            }} />
          ) : null)}
          {reserveesTrouvees.slice(0, 8).map((c) => (
            <Link key={c.id} href={`/bookings/reserve?projet_id=${annonce?.projet_id ?? ""}`} className="font-medium text-coral hover:underline">
              {nomComplet(c.figurants)} → 🗄️ en réserve
            </Link>
          ))}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error.message}
        </div>
      )}

      <CandidaturesTable
        rows={pagedRows}
        summaries={summaries}
        onglets={onglets}
        projetId={annonce?.projet_id ?? null}
        projets={projetOption}
        triIds={candidatures.map((c) => c.id)}
        vue={vue}
        geo={geoCandidatures}
        decor={ciblage && decor && annonce ? { lat: decor.lat, lng: decor.lng, titre: annonce.lieu_decor ?? "Décor", rayonKm: annonce.lieu_decor_rayon_km } : null}
        recherche={recherche}
        jours={jours}
        annonceId={annonceId}
        roleCastingLie={annonce?.casting_role_id ?? null}
        etiquettes={etiquettes}
        etiquettesParCandidature={Object.fromEntries(etiquettesParCandidature)}
        pagination={
          <>
            {pagedRows.length === 0 && (
              <p className="py-10 text-center text-sm text-text-muted">
                {onglet === "a_trier" && actifs.length === 0
                  ? "Plus personne à trier 🎉"
                  : "Personne dans cet onglet avec ces filtres."}
              </p>
            )}
            {totalPages > 1 && (
              <nav aria-label="Pages" className="flex flex-wrap items-center justify-center gap-2 text-sm">
                {[
                  { label: "« Première", cible: 1, inactif: page <= 1 },
                  { label: "← Précédent", cible: page - 1, inactif: page <= 1 },
                ].map((b) => (
                  <Link
                    key={b.label}
                    href={pageHref(b.cible)}
                    aria-disabled={b.inactif}
                    className={cn(
                      "rounded-full border border-border-strong px-4 py-2 font-medium transition-colors",
                      b.inactif ? "pointer-events-none opacity-40" : "hover:border-coral/60 hover:text-text"
                    )}
                  >
                    {b.label}
                  </Link>
                ))}
                {/* Numéros : la première, la dernière et les deux voisines de la
                    page en cours, « … » entre les trous. */}
                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter((p) => p === 1 || p === totalPages || Math.abs(p - page) <= 2)
                  .flatMap((p, i, liste) => [
                    ...(i > 0 && p - liste[i - 1] > 1 ? [<span key={`trou-${p}`} className="text-text-muted">…</span>] : []),
                    <Link
                      key={p}
                      href={pageHref(p)}
                      aria-current={p === page ? "page" : undefined}
                      className={cn(
                        "min-w-9 rounded-full border px-3 py-2 text-center font-medium tabular-nums transition-colors",
                        p === page
                          ? "pointer-events-none border-coral bg-coral/15 text-coral"
                          : "border-border-strong text-text hover:border-coral/60 hover:text-text"
                      )}
                    >
                      {p}
                    </Link>,
                  ])}
                {[
                  { label: "Suivant →", cible: page + 1, inactif: page >= totalPages },
                  { label: "Dernière »", cible: totalPages, inactif: page >= totalPages },
                ].map((b) => (
                  <Link
                    key={b.label}
                    href={pageHref(b.cible)}
                    aria-disabled={b.inactif}
                    className={cn(
                      "rounded-full border border-border-strong px-4 py-2 font-medium transition-colors",
                      b.inactif ? "pointer-events-none opacity-40" : "hover:border-coral/60 hover:text-text"
                    )}
                  >
                    {b.label}
                  </Link>
                ))}
              </nav>
            )}
          </>
        }
      />
    </div>
  );
}
