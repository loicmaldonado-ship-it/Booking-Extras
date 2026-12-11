import { comparerNoms } from "@/lib/noms";
import { lireParLots } from "@/lib/supabase/par-lots";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCachedSignedUrls } from "@/lib/supabase/signed-urls";
import type { Figurant, FigurantPhoto } from "@/lib/figurants/types";
import type { BookingStatut, CovoiturageRole } from "@/lib/bookings/types";
import { EMPLACEMENTS_OBLIGATOIRES, emplacementsManquants, photosAComplete } from "@/lib/candidatures/photos-manquantes";

export type FigurantPhotoWithUrl = Omit<FigurantPhoto, "url"> & { url: string | null };

export type ConfirmedBooking = {
  id: string;
  heure_convocation: string | null;
  fonction: string | null;
  cachet: string | null;
  figurant: Figurant;
};

// Par défaut, seulement les confirmé·es (documents de tournage) ; les
// trombis et fiches mensuration peuvent aussi viser d'autres statuts
// (proposé·es, PER…), voir lib/documents/statuts.ts.
export async function getConfirmedBookings(
  projetId: string,
  date: string,
  statuts: BookingStatut[] = ["confirmé"]
): Promise<ConfirmedBooking[]> {
  const supabase = createAdminClient();

  const { data } = await supabase
    .from("bookings")
    .select("id, heure_convocation, fonction, cachet, figurants!bookings_figurant_id_fkey(*)")
    .eq("projet_id", projetId)
    .eq("date", date)
    .in("statut", statuts)
    .returns<
      { id: string; heure_convocation: string | null; fonction: string | null; cachet: string | null; figurants: Figurant | null }[]
    >();

  return (data ?? [])
    .filter((b): b is typeof b & { figurants: Figurant } => !!b.figurants)
    .map((b) => ({
      id: b.id,
      heure_convocation: b.heure_convocation,
      fonction: b.fonction,
      cachet: b.cachet,
      figurant: b.figurants,
    }))
    .sort((a, b) => comparerNoms(a.figurant, b.figurant));
}

export type CovoiturageInfo = {
  covoiturage_role: CovoiturageRole | null;
  covoiturage_lieu_depart: string | null;
  covoiturage_places_disponibles: number | null;
  covoiturage_conducteur_id: string | null;
};

// Champs covoiturage par figurant·e, pour la journée — vivent sur bookings
// (voir src/lib/bookings/types.ts), pas sur ConfirmedBooking, pour ne pas
// les charger sur tous les autres documents qui n'en ont pas besoin.
export async function getCovoiturageByFigurant(
  projetId: string,
  date: string
): Promise<Map<string, CovoiturageInfo>> {
  const supabase = createAdminClient();
  const { data } = await supabase
    .from("bookings")
    .select("figurant_id, covoiturage_role, covoiturage_lieu_depart, covoiturage_places_disponibles, covoiturage_conducteur_id")
    .eq("projet_id", projetId)
    .eq("date", date)
    .returns<(CovoiturageInfo & { figurant_id: string })[]>();

  const map = new Map<string, CovoiturageInfo>();
  for (const row of data ?? []) {
    map.set(row.figurant_id, {
      covoiturage_role: row.covoiturage_role,
      covoiturage_lieu_depart: row.covoiturage_lieu_depart,
      covoiturage_places_disponibles: row.covoiturage_places_disponibles,
      covoiturage_conducteur_id: row.covoiturage_conducteur_id,
    });
  }
  return map;
}

export async function getPhotosByFigurantId(figurantIds: string[], supabase = createAdminClient()) {
  if (figurantIds.length === 0) return new Map<string, FigurantPhotoWithUrl[]>();

  // Par lots : une journée de 300 personnes (ou 150 personnes à 8 photos) dépassait les limites d'une requête
  // unique — tous les portraits disparaissaient d'un coup, sans erreur.
  const { data: photos } = await lireParLots<FigurantPhoto>(figurantIds, (lot, from, to) =>
    supabase.from("figurant_photos").select("*").in("figurant_id", lot).order("id").range(from, to).returns<FigurantPhoto[]>()
  );

  // Une seule requête pour signer tous les chemins d'un coup — un appel par
  // photo ici a fait ramper des pages à des centaines de figurant·es (un
  // aller-retour Storage par photo, tous attendus en parallèle). Passée par
  // le cache partagé (voir signed-urls.ts) pour que la même URL revienne
  // d'une vue à l'autre au lieu d'un nouveau jeton à chaque fois — triée
  // pour que l'ordre des chemins ne fasse pas rater le cache.
  const paths = (photos ?? []).map((p) => p.storage_path).sort();
  const signedUrls = await getCachedSignedUrls("figurant-photos", paths);
  const urlByPath = new Map(signedUrls.map((s) => [s.path, s.signedUrl ?? null]));
  const withUrls = (photos ?? []).map((p) => ({ ...p, url: urlByPath.get(p.storage_path) ?? null }));

  const map = new Map<string, FigurantPhotoWithUrl[]>();
  for (const photo of withUrls) {
    const list = map.get(photo.figurant_id) ?? [];
    list.push(photo);
    map.set(photo.figurant_id, list);
  }
  return map;
}

export type FutureBooking = { id: string; date: string; projetNom: string };

export async function getFutureBookingsByFigurant(figurantIds: string[], fromDate: string, supabase = createAdminClient()) {
  if (figurantIds.length === 0) return new Map<string, FutureBooking[]>();

  const { data } = await lireParLots<{ id: string; figurant_id: string; date: string; projets: { nom: string } | null }>(
    figurantIds,
    (lot, from, to) =>
      supabase
        .from("bookings")
        .select("id, figurant_id, date, projets(nom)")
        .in("figurant_id", lot)
        .gte("date", fromDate)
        .neq("statut", "annulé")
        .order("date", { ascending: true })
        .order("id")
        .range(from, to)
        .returns<{ id: string; figurant_id: string; date: string; projets: { nom: string } | null }[]>()
  );

  const map = new Map<string, FutureBooking[]>();
  for (const b of data.sort((x, y) => x.date.localeCompare(y.date))) {
    const list = map.get(b.figurant_id) ?? [];
    list.push({ id: b.id, date: b.date, projetNom: b.projets?.nom ?? "" });
    map.set(b.figurant_id, list);
  }
  return map;
}

// Sur les documents d'un projet précis (trombis, fiches, bordereaux...), la
// photo en tenue prise pendant l'essayage de CE projet remplace le portrait
// générique — le portrait reste utilisé partout ailleurs (Base Profils,
// autres projets).
export function pickPortrait(photos: FigurantPhotoWithUrl[] | undefined, projetId?: string) {
  if (!photos) return null;
  if (projetId) {
    const tenue = photos.find((p) => p.type === "tenue" && p.projet_id === projetId);
    if (tenue) return tenue;
  }
  return photos.find((p) => p.type === "portrait") ?? null;
}

// Photo de visage de chaque personne, rien d'autre : pour les cartes, qui montrent des centaines de visages sans
// charger toutes leurs photos. Le « portrait » le plus récent ; à défaut une photo « tenue » ou « autre » (jamais les
// pieds, le selfie de vérification, le véhicule ni les photos de casting). Les ids sont envoyés par paquets (limite de
// la requête) et seuls les chemins retenus sont signés, en un seul appel.
const RANG_VISAGE: Record<string, number> = { portrait: 0, tenue: 1, autre: 2 };

// Signature par paquets de 100 chemins, en parallèle : un seul appel avec plusieurs milliers de chemins (Base Profils)
// dépasse ce que Storage accepte d'un coup et ne rendait aucune URL. Chaque paquet passe par le cache partagé.
async function signerChemins(chemins: string[]) {
  const uniques = Array.from(new Set(chemins)).sort();
  const paquets: string[][] = [];
  for (let i = 0; i < uniques.length; i += 100) paquets.push(uniques.slice(i, i + 100));
  const resultats = (await Promise.all(paquets.map((p) => getCachedSignedUrls("figurant-photos", p)))).flat();
  return new Map(resultats.map((x) => [x.path, x.signedUrl ?? null]));
}

export async function getPortraitsByFigurantId(figurantIds: string[], supabase = createAdminClient()) {
  const portraits = new Map<string, string>();
  const ids = Array.from(new Set(figurantIds));
  if (ids.length === 0) return portraits;
  // Paquets de 60 : une personne peut avoir jusqu'à 20 photos et la réponse est coupée à 1000 lignes sans erreur.
  const paquets: string[][] = [];
  for (let i = 0; i < ids.length; i += 60) paquets.push(ids.slice(i, i + 60));
  const lignes = (
    await Promise.all(
      paquets.map(async (paquet) => {
        const { data, error } = await supabase
          .from("figurant_photos")
          .select("figurant_id, type, storage_path, created_at")
          .in("type", Object.keys(RANG_VISAGE))
          .is("casting_entry_id", null)
          .in("figurant_id", paquet)
          .order("created_at", { ascending: false })
          .returns<{ figurant_id: string; type: string; storage_path: string; created_at: string }[]>();
        if (error) console.error("getPortraitsByFigurantId :", error.message);
        return data ?? [];
      })
    )
  ).flat();
  const choisi = new Map<string, { rang: number; chemin: string }>();
  for (const l of lignes) {
    const rang = RANG_VISAGE[l.type] ?? 9;
    const actuel = choisi.get(l.figurant_id);
    // Lignes déjà triées de la plus récente à la plus ancienne : à rang égal, la première gagne.
    if (!actuel || rang < actuel.rang) choisi.set(l.figurant_id, { rang, chemin: l.storage_path });
  }
  const urls = await signerChemins(Array.from(choisi.values()).map((c) => c.chemin));
  for (const [id, c] of choisi) {
    const url = urls.get(c.chemin);
    if (url) portraits.set(id, url);
  }
  return portraits;
}

// Photo de l'emplacement « portrait » envoyée avec chaque candidature (c'est celle que la personne a choisie pour cette
// annonce, pas forcément le portrait de sa fiche). Candidatures sans cette photo : absentes du résultat.
export async function getPortraitsParCandidature(candidatureIds: string[], supabase = createAdminClient()) {
  const portraits = new Map<string, string>();
  if (candidatureIds.length === 0) return portraits;
  const lignes: { candidature_id: string; figurant_photos: { storage_path: string } | null }[] = [];
  for (let i = 0; i < candidatureIds.length; i += 150) {
    const { data } = await supabase
      .from("candidature_photos")
      .select("candidature_id, figurant_photos(storage_path)")
      .eq("emplacement", "portrait")
      .in("candidature_id", candidatureIds.slice(i, i + 150))
      .order("ordre")
      .returns<typeof lignes>();
    lignes.push(...(data ?? []));
  }
  const urls = await signerChemins(lignes.flatMap((l) => (l.figurant_photos ? [l.figurant_photos.storage_path] : [])));
  for (const l of lignes) {
    const url = l.figurant_photos ? urls.get(l.figurant_photos.storage_path) : null;
    if (url && !portraits.has(l.candidature_id)) portraits.set(l.candidature_id, url);
  }
  return portraits;
}

// Cachet et fonction ne vivent que sur les bookings, pas sur les essayages
// — pour les documents essayage (planning partagé, fiches), on reprend
// ceux du booking le plus récent de la personne sur ce projet qui les
// renseigne réellement (un booking plus récent mais pas encore rempli ne
// doit pas masquer le cachet/fonction d'un booking antérieur).
export async function getCachetFonctionByFigurant(projetId: string, figurantIds: string[]) {
  const supabase = createAdminClient();
  const map = new Map<string, { cachet: string | null; fonction: string | null }>();
  if (figurantIds.length === 0) return map;

  const { data } = await lireParLots<{ figurant_id: string; cachet: string | null; fonction: string | null; date: string }>(
    figurantIds,
    (lot, from, to) =>
      supabase
        .from("bookings")
        .select("figurant_id, cachet, fonction, date")
        .eq("projet_id", projetId)
        .in("figurant_id", lot)
        .order("date", { ascending: false })
        .order("id")
        .range(from, to)
  );

  for (const b of data.sort((x, y) => y.date.localeCompare(x.date))) {
    const existing = map.get(b.figurant_id);
    const hasData = b.cachet !== null || b.fonction !== null;
    if (!existing || (hasData && existing.cachet === null && existing.fonction === null)) {
      map.set(b.figurant_id, { cachet: b.cachet, fonction: b.fonction });
    }
  }
  return map;
}

// Dates de tournage d'une personne sur CE projet précis (contrairement à
// getFutureBookingsByFigurant, pas de fuite vers d'autres projets — utile
// pour les liens de partage scopés à un seul projet).
export async function getProjetBookingDatesByFigurant(projetId: string, figurantIds: string[]) {
  const supabase = createAdminClient();
  const map = new Map<string, FutureBooking[]>();
  if (figurantIds.length === 0) return map;

  const { data } = await lireParLots<{ id: string; figurant_id: string; date: string }>(
    figurantIds,
    (lot, from, to) =>
      supabase
        .from("bookings")
        .select("id, figurant_id, date")
        .eq("projet_id", projetId)
        .in("figurant_id", lot)
        // Un lien public ne montre que du confirmé : jamais une date où la personne est encore en PER, proposée…
        .eq("statut", "confirmé")
        .order("date", { ascending: true })
        .order("id")
        .range(from, to)
        .returns<{ id: string; figurant_id: string; date: string }[]>()
  );

  for (const b of data.sort((x, y) => x.date.localeCompare(y.date))) {
    const list = map.get(b.figurant_id) ?? [];
    // Sans nom de projet : c'est celui du lien, et son vrai nom ne doit pas sortir si le projet a un nom de code.
    list.push({ id: b.id, date: b.date, projetNom: "" });
    map.set(b.figurant_id, list);
  }
  return map;
}

export function pickFichePhotos(photos: FigurantPhotoWithUrl[] | undefined, projetId?: string) {
  if (!photos) return [];
  // Les photos "en tenue" d'un autre projet ne concernent pas ce document.
  // La photo du véhicule n'est jamais une photo de la personne : jamais sur une fiche (Baclet, 08/12/2026 : sa
  // voiture sortait en tête de sa fiche mensu).
  const relevant = photos.filter((p) => p.type !== "vehicule" && (p.type !== "tenue" || p.projet_id === projetId));
  const tenue = projetId ? relevant.filter((p) => p.type === "tenue") : [];
  const order: FigurantPhoto["type"][] = ["portrait", "pied", "autre", "selfie", "casting"];
  // Un type absent de la liste passe après les autres (indexOf -1 le mettait en tête).
  const rang = (t: FigurantPhoto["type"]) => (order.includes(t) ? order.indexOf(t) : order.length);
  const others = relevant
    .filter((p) => p.type !== "tenue")
    .sort((a, b) => rang(a.type) - rang(b.type));
  return [...tenue, ...others].slice(0, 3);
}

/** `?photos=id1,id2,id3` de l'adresse de la fiche mensu → identifiants (3 au plus, format UUID seulement). */
export function idsPhotosChoisies(param: string | undefined): string[] {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  return Array.from(new Set((param ?? "").split(",").map((s) => s.trim()).filter((s) => uuid.test(s)))).slice(0, 3);
}

/** Photos qu'on peut mettre sur une fiche mensu : toutes celles de la personne, sauf la tenue d'un autre projet. */
export function photosChoisissablesFiche(photos: FigurantPhotoWithUrl[] | undefined, projetId?: string) {
  return (photos ?? []).filter((p) => p.type !== "tenue" || p.projet_id === projetId);
}

/**
 * Fiche mensu (08/12/2026, demande de Loïc) : par défaut UN portrait, UNE photo en pied, UN selfie (les plus récents),
 * complétés si l'un manque par la tenue du projet puis les autres photos — jamais le véhicule par défaut. `choix` :
 * les photos choisies à la main (3 au plus, dans l'ordre du choix), y compris le véhicule si on le veut vraiment.
 */
export function photosFicheMensu(photos: FigurantPhotoWithUrl[] | undefined, projetId?: string, choix: string[] = []) {
  const possibles = photosChoisissablesFiche(photos, projetId);
  const choisies = choix.map((id) => possibles.find((p) => p.id === id)).filter((p): p is FigurantPhotoWithUrl => !!p);
  if (choisies.length > 0) return choisies.slice(0, 3);
  const recentes = possibles
    .filter((p) => p.type !== "vehicule")
    .sort((a, b) => (b.prise_le ?? b.created_at).localeCompare(a.prise_le ?? a.created_at));
  const parDefaut = (["portrait", "pied", "selfie"] as const)
    .map((t) => recentes.find((p) => p.type === t))
    .filter((p): p is FigurantPhotoWithUrl => !!p);
  const ordreComplement: FigurantPhoto["type"][] = ["tenue", "portrait", "pied", "selfie", "autre", "casting"];
  const rang = (t: FigurantPhoto["type"]) => (ordreComplement.includes(t) ? ordreComplement.indexOf(t) : ordreComplement.length);
  const complement = recentes.filter((p) => !parDefaut.includes(p)).sort((a, b) => rang(a.type) - rang(b.type));
  return [...parDefaut, ...complement].slice(0, 3);
}

// Photos propres à chaque candidature (candidature_photos) : envoyées pour
// l'annonce ou reprises du compte, dans l'ordre du formulaire. Le type est
// remplacé par l'emplacement choisi (une photo du compte reprise comme
// portrait s'affiche comme portrait). Les anciennes candidatures, sans lien,
// sont absentes du résultat : l'appelant affiche alors les photos du compte.
export async function getPhotosParCandidature(candidatureIds: string[]) {
  const supabase = createAdminClient();
  const map = new Map<string, FigurantPhotoWithUrl[]>();
  if (candidatureIds.length === 0) return map;

  const lignes: { candidature_id: string; emplacement: FigurantPhoto["type"]; ordre: number; figurant_photos: FigurantPhoto | null }[] = [];
  for (let i = 0; i < candidatureIds.length; i += 150) {
    const { data } = await supabase
      .from("candidature_photos")
      .select("candidature_id, emplacement, ordre, figurant_photos(*)")
      .in("candidature_id", candidatureIds.slice(i, i + 150))
      .order("ordre")
      .returns<typeof lignes>();
    lignes.push(...(data ?? []));
  }

  // Candidature dont les photos rattachées ne couvrent pas portrait / pied / selfie : on complète avec la photo la
  // plus récente de la fiche pour chaque emplacement manquant (les candidatures sans aucun lien restent gérées par
  // l'appelant, qui affiche alors les photos du compte).
  const liensParCandidature = new Map<string, typeof lignes>();
  for (const l of lignes) liensParCandidature.set(l.candidature_id, [...(liensParCandidature.get(l.candidature_id) ?? []), l]);
  const incompletes = Array.from(liensParCandidature.entries()).filter(([, ls]) => emplacementsManquants(ls).length > 0);
  if (incompletes.length > 0) {
    const ids = incompletes.map(([id]) => id);
    const figurantParCandidature = new Map<string, string>();
    for (let i = 0; i < ids.length; i += 150) {
      const { data } = await supabase.from("candidatures").select("id, figurant_id").in("id", ids.slice(i, i + 150));
      for (const c of data ?? []) figurantParCandidature.set(c.id, c.figurant_id);
    }
    const figurantIds = Array.from(new Set(figurantParCandidature.values()));
    const photosFiche: FigurantPhoto[] = [];
    for (let i = 0; i < figurantIds.length; i += 150) {
      const { data } = await supabase
        .from("figurant_photos")
        .select("*")
        .in("figurant_id", figurantIds.slice(i, i + 150))
        .in("type", [...EMPLACEMENTS_OBLIGATOIRES])
        .returns<FigurantPhoto[]>();
      photosFiche.push(...(data ?? []));
    }
    for (const [candidatureId, ls] of incompletes) {
      const figurantId = figurantParCandidature.get(candidatureId);
      if (!figurantId) continue;
      const liees = ls.flatMap((l) => (l.figurant_photos ? [{ id: l.figurant_photos.id, emplacement: l.emplacement }] : []));
      const ajouts = photosAComplete(liees, photosFiche.filter((p) => p.figurant_id === figurantId));
      for (const [i, a] of ajouts.entries()) {
        lignes.push({ candidature_id: candidatureId, emplacement: a.emplacement, ordre: 1000 + i, figurant_photos: a.photo });
      }
    }
  }

  const paths = lignes.flatMap((l) => (l.figurant_photos ? [l.figurant_photos.storage_path] : [])).sort();
  const signedUrls = await getCachedSignedUrls("figurant-photos", paths);
  const urlByPath = new Map(signedUrls.map((s) => [s.path, s.signedUrl ?? null]));
  for (const l of lignes) {
    if (!l.figurant_photos) continue;
    const liste = map.get(l.candidature_id) ?? [];
    liste.push({ ...l.figurant_photos, type: l.emplacement, url: urlByPath.get(l.figurant_photos.storage_path) ?? null });
    map.set(l.candidature_id, liste);
  }
  return map;
}
