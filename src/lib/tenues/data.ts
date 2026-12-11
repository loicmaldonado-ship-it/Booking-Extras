import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCachedSignedUrls } from "@/lib/supabase/signed-urls";
import { lireParLots } from "@/lib/supabase/par-lots";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { trierParNom } from "@/lib/noms";
import { sortiesDuProjet } from "@/lib/bookings/sorties";
import { LIBELLE_SORTIE, cleSortie, visibleCostumeJournee, type MotifSortie } from "@/lib/bookings/sorties-regles";
import type { DemandeTenue, ImageMoodboard, MessageTenue, PhotoTenue } from "./types";

// Lectures des propositions de tenues. Toujours appelées APRÈS une vérification d'accès (compte de l'équipe, lien
// costume valide ou jeton personnel valide) : elles utilisent le client serveur, qui ignore la RLS.

export const BUCKET_TENUES = "tenues";
const JETON_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LIEN_RE = /^[A-Za-z0-9]{16,64}$/;

type ProjetPublic = { id: string; nom: string; confidentiel: boolean; nom_code: string | null; archive: boolean };

// Lien personnel d'une personne : la demande, son projet (jamais un projet archivé).
export async function demandeParJeton(token: string) {
  if (!JETON_RE.test(token)) return null;
  const { data } = await createAdminClient()
    .from("tenue_demandes")
    .select("id, projet_id, figurant_id, date, minimum, consigne, close, envoyee_le, figurants(prenom, nom), projets(id, nom, confidentiel, nom_code, archive)")
    .eq("token", token)
    .maybeSingle<{
      id: string;
      projet_id: string;
      figurant_id: string;
      date: string;
      minimum: number;
      consigne: string | null;
      close: boolean;
      envoyee_le: string | null;
      figurants: { prenom: string; nom: string } | null;
      projets: ProjetPublic | null;
    }>();
  if (!data || !data.projets || data.projets.archive) return null;
  return data;
}

// Lien de l'équipe costume : le projet couvert (jamais un projet archivé).
export async function projetParLienCostume(token: string): Promise<ProjetPublic | null> {
  if (!LIEN_RE.test(token)) return null;
  const supabase = createAdminClient();
  // Le lien des propositions de tenues, ou le lien costume (tout-en-un) dont c'est l'un des trois volets.
  const { data: lien } = await supabase.from("partage_liens").select("projet_id").eq("token", token).in("type", ["tenues", "costume"]).maybeSingle();
  if (!lien) return null;
  const { data: projet } = await supabase
    .from("projets")
    .select("id, nom, confidentiel, nom_code, archive")
    .eq("id", lien.projet_id)
    .maybeSingle<ProjetPublic>();
  return projet && !projet.archive ? projet : null;
}

// Une personne qui ne vient plus n'a plus de contact affiché.
function contactsEtSortie(d: LigneDemande, motif: MotifSortie | null, contacts: boolean) {
  return {
    sortie: motif ? LIBELLE_SORTIE[motif] : null,
    telephone: contacts && !motif ? d.figurants?.telephone ?? null : null,
    email: contacts && !motif ? d.figurants?.email ?? null : null,
  };
}

type LigneDemande = {
  id: string;
  figurant_id: string;
  date: string;
  minimum: number;
  consigne: string | null;
  close: boolean;
  envoyee_le: string | null;
  figurants: { prenom: string; nom: string; telephone?: string | null; email?: string | null } | null;
};

// Demandes d'un projet (option : d'une date, ou une seule demande), avec photos signées et fil d'échanges, triées par
// date puis nom.
// `contacts` : joint téléphone et email (lien costume réglé pour les montrer) — jamais lus sinon.
// `confirmesSeulement` (lien costume) : seulement les personnes confirmées ce jour-là, et celles qui l'ont été puis ne
// viennent plus ; jamais quelqu'un en PER ou proposé.
export async function demandesDuProjet(projetId: string, date?: string | null, demandeId?: string, { contacts = false, confirmesSeulement = false }: { contacts?: boolean; confirmesSeulement?: boolean } = {}): Promise<DemandeTenue[]> {
  const supabase = createAdminClient();
  let requete = supabase
    .from("tenue_demandes")
    .select(`id, figurant_id, date, minimum, consigne, close, envoyee_le, figurants(prenom, nom${contacts ? ", telephone, email" : ""})`)
    .eq("projet_id", projetId);
  if (date) requete = requete.eq("date", date);
  if (demandeId) requete = requete.eq("id", demandeId);
  const { data: toutes } = await requete.order("date").order("id").returns<LigneDemande[]>();
  if (!toutes?.length) return [];
  // Qui ne vient plus ce jour-là (annulé·e, désisté·e, retiré·e) : la fiche le dit, pour ne plus écrire à la personne.
  const sorties = await sortiesDuProjet(projetId);
  const demandes = confirmesSeulement ? toutes.filter((d) => visibleCostumeJournee(sorties, d.figurant_id, d.date)) : toutes;
  if (demandes.length === 0) return [];

  const ids = demandes.map((d) => d.id);
  const [{ data: photos }, { data: messages }] = await Promise.all([
    lireParLots<Omit<PhotoTenue, "url"> & { demande_id: string; storage_path: string }>(ids, (lot, from, to) =>
      supabase
        .from("tenue_photos")
        .select("id, demande_id, storage_path, legende, statut, avis, avis_par, created_at")
        .in("demande_id", lot)
        .order("created_at")
        .order("id")
        .range(from, to)
    ),
    lireParLots<MessageTenue & { demande_id: string }>(ids, (lot, from, to) =>
      supabase
        .from("tenue_messages")
        .select("id, demande_id, auteur, nom, corps, created_at")
        .in("demande_id", lot)
        .order("created_at")
        .order("id")
        .range(from, to)
    ),
  ]);
  const chemins = photos.map((p) => p.storage_path).sort();
  const signees = await getCachedSignedUrls(BUCKET_TENUES, chemins);
  const urlParChemin = new Map(signees.map((s) => [s.path, s.signedUrl ?? null]));

  const photosPar = new Map<string, PhotoTenue[]>();
  for (const p of photos.sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    const { demande_id, storage_path, ...reste } = p;
    (photosPar.get(demande_id) ?? photosPar.set(demande_id, []).get(demande_id)!).push({ ...reste, url: urlParChemin.get(storage_path) ?? null });
  }
  const messagesPar = new Map<string, MessageTenue[]>();
  for (const m of messages.sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    const { demande_id, ...reste } = m;
    (messagesPar.get(demande_id) ?? messagesPar.set(demande_id, []).get(demande_id)!).push(reste);
  }

  const parDate = new Map<string, LigneDemande[]>();
  for (const d of demandes) (parDate.get(d.date) ?? parDate.set(d.date, []).get(d.date)!).push(d);
  return Array.from(parDate.keys())
    .sort()
    .flatMap((jour) => trierParNom(parDate.get(jour)!, (d) => d.figurants))
    .map((d) => ({
      id: d.id,
      figurant_id: d.figurant_id,
      prenom: d.figurants?.prenom ?? "",
      nom: d.figurants?.nom ?? "",
      date: d.date,
      minimum: d.minimum,
      consigne: d.consigne,
      close: d.close,
      envoyee_le: d.envoyee_le,
      photos: photosPar.get(d.id) ?? [],
      messages: messagesPar.get(d.id) ?? [],
      ...contactsEtSortie(d, sorties.parCle.get(cleSortie(d.figurant_id, d.date)) ?? null, contacts),
    }));
}

// Moodboard d'une journée : ses images + celles valables pour tout le projet. Sans date : tout le moodboard du projet.
export async function moodboard(projetId: string, date?: string | null): Promise<ImageMoodboard[]> {
  const supabase = createAdminClient();
  let requete = supabase.from("tenue_moodboard").select("id, date, storage_path, created_at").eq("projet_id", projetId);
  if (date) requete = requete.or(`date.is.null,date.eq.${date}`);
  const { data } = await requete.order("created_at").order("id");
  if (!data?.length) return [];
  const signees = await getCachedSignedUrls(BUCKET_TENUES, data.map((m) => m.storage_path).sort());
  const urlParChemin = new Map(signees.map((s) => [s.path, s.signedUrl ?? null]));
  return data.map((m) => ({ id: m.id, date: m.date, url: urlParChemin.get(m.storage_path) ?? null }));
}

// Demandes ouvertes d'une personne (espace perso) — projets non archivés seulement.
export async function demandesOuvertesDuFigurant(figurantId: string) {
  const { data } = await createAdminClient()
    .from("tenue_demandes")
    .select("token, date, minimum, close, projets!inner(nom, confidentiel, nom_code, archive), tenue_photos(count)")
    .eq("figurant_id", figurantId)
    .eq("close", false)
    .eq("projets.archive", false)
    .order("date")
    .returns<{
      token: string;
      date: string;
      minimum: number;
      close: boolean;
      projets: { nom: string; confidentiel: boolean; nom_code: string | null; archive: boolean };
      tenue_photos: { count: number }[];
    }[]>();
  return (data ?? []).map((d) => ({
    token: d.token,
    date: d.date,
    minimum: d.minimum,
    projet: d.projets,
    nbPhotos: d.tenue_photos?.[0]?.count ?? 0,
  }));
}

// Fichiers à effacer du stockage quand un projet est supprimé (les lignes partent en cascade, pas les fichiers).
export async function cheminsTenuesDuProjet(projetId: string): Promise<string[]> {
  const supabase = createAdminClient();
  const [{ data: photos }, { data: images }] = await Promise.all([
    fetchAll<{ storage_path: string }>((from, to) =>
      supabase.from("tenue_photos").select("storage_path").eq("projet_id", projetId).order("id").range(from, to)
    ),
    fetchAll<{ storage_path: string }>((from, to) =>
      supabase.from("tenue_moodboard").select("storage_path").eq("projet_id", projetId).order("id").range(from, to)
    ),
  ]);
  return [...photos, ...images].map((r) => r.storage_path);
}

// Archivage d'un projet (décision de Loïc, 05/12/2026) : les photos de tenues et le moodboard sont effacés
// définitivement (fichiers puis lignes). Les fichiers d'abord : en cas d'échec, rien n'est perdu de vue et l'archivage
// peut être relancé. Les demandes et les échanges restent (le lien personnel ne s'ouvre plus sur un projet archivé).
export async function effacerPhotosTenues(projetId: string): Promise<{ error?: string }> {
  const supabase = createAdminClient();
  const chemins = await cheminsTenuesDuProjet(projetId);
  for (let i = 0; i < chemins.length; i += 500) {
    const { error } = await supabase.storage.from(BUCKET_TENUES).remove(chemins.slice(i, i + 500));
    if (error) return { error: "Les photos de tenues n'ont pas pu être effacées." };
  }
  const [photos, images] = await Promise.all([
    supabase.from("tenue_photos").delete().eq("projet_id", projetId),
    supabase.from("tenue_moodboard").delete().eq("projet_id", projetId),
  ]);
  if (photos.error || images.error) return { error: "Les photos de tenues n'ont pas pu être effacées." };
  return {};
}
