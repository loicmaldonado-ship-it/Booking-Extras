"use server";

import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCachedSignedUrl } from "@/lib/supabase/signed-urls";
import { getCurrentProfile, getAccessibleProjetIds, idsOrNone } from "@/lib/auth/session";
import { comedienPoolIdFor } from "@/lib/figurants/comedien-privacy";
import type { FigurantMessage } from "@/lib/candidats/types";

export type PreviewBooking = {
  id: string;
  date: string;
  fonction: string | null;
  cachet: string | null;
  statut: string;
  projetLabel: string;
};

export type PreviewMessage = FigurantMessage & { projetLabel: string | null };

// Ce qui concerne le booking du jour (aperçu ouvert depuis la page Bookings).
export type PreviewJour = {
  // Échanges liés à ce booking ou à son projet (dont les réponses mail), du plus récent au plus ancien.
  messages: PreviewMessage[];
  // Envois suivis (onglet Messages) reçus pour ce booking : mail ou texto, « bien reçu » ou non.
  envois: { id: string; titre: string; canal: "email" | "texto"; envoyeLe: string | null; accuseLe: string | null; erreur: string | null }[];
  // Pièces jointes à la convocation de cette journée (encore valides).
  pieces: { id: string; nom: string }[];
};

export type FigurantPreview = {
  id: string;
  prenom: string;
  nom: string;
  ville: string | null;
  telephone: string | null;
  email: string | null;
  portraitUrl: string | null;
  bookings: PreviewBooking[];
  messages: PreviewMessage[];
  jour?: PreviewJour;
};

// Données de l'aperçu rapide (popup) depuis Base Profils — volontairement
// limitées (dernières lignes seulement) et chargées à la demande (un
// figurant à la fois, à l'ouverture du popup), jamais pour toute une page
// de résultats d'un coup : voir le correctif de scale sur Base Profils.
const BOOKINGS_LIMIT = 15;
const MESSAGES_LIMIT = 30;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// bookingId : aperçu ouvert depuis la page Bookings, on ajoute ce qui concerne ce booking (échanges, envois, pièces).
export async function getFigurantPreview(figurantId: string, bookingId?: string): Promise<FigurantPreview | { error: string }> {
  // Publicly callable Server Action: authenticate BEFORE any service-role read.
  const profile = await getCurrentProfile();
  if (!profile) return { error: "Non autorisé." };
  const supabase = createAdminClient();

  const { data: figurant } = await (await createServerSupabaseClient())
    .from("figurants")
    .select("id, prenom, nom, ville, telephone, email, est_comedien, comedien_pool_id")
    .eq("id", figurantId)
    .maybeSingle();
  if (!figurant) return { error: "Profil introuvable." };
  if (figurant.est_comedien && !profile.isOwner &&
      figurant.comedien_pool_id !== comedienPoolIdFor(profile)) {
    return { error: "Profil introuvable." };
  }

  const { data: photos } = await (await createServerSupabaseClient())
    .from("figurant_photos")
    .select("storage_path, type")
    .eq("figurant_id", figurantId)
    .eq("type", "portrait")
    .limit(1);
  const portraitPath = photos?.[0]?.storage_path;
  const portraitUrl = portraitPath ? await getCachedSignedUrl("figurant-photos", portraitPath) : null;

  const accessibleIds = await getAccessibleProjetIds(profile);

  let bookingsQuery = supabase
    .from("bookings")
    .select("id, date, fonction, cachet, statut, projet_id, projets(nom, nom_code)")
    .eq("figurant_id", figurantId)
    .order("date", { ascending: false })
    .limit(BOOKINGS_LIMIT);
  if (accessibleIds !== null) bookingsQuery = bookingsQuery.in("projet_id", idsOrNone(accessibleIds));
  const { data: bookingsRaw } = await bookingsQuery.returns<
    { id: string; date: string; fonction: string | null; cachet: string | null; statut: string; projet_id: string; projets: { nom: string; nom_code: string | null } | null }[]
  >();

  let messagesQuery = supabase
    .from("figurant_messages")
    .select("*")
    .eq("figurant_id", figurantId)
    .order("created_at", { ascending: false })
    .limit(MESSAGES_LIMIT);
  if (accessibleIds !== null) {
    messagesQuery = messagesQuery.or(`projet_id.is.null,projet_id.in.(${idsOrNone(accessibleIds).join(",")})`);
  }
  const { data: messagesRaw } = await messagesQuery.returns<FigurantMessage[]>();

  const projetIds = Array.from(new Set((messagesRaw ?? []).map((m) => m.projet_id).filter((id): id is string => !!id)));
  const { data: projets } =
    projetIds.length > 0 ? await supabase.from("projets").select("id, nom, nom_code").in("id", projetIds) : { data: [] };
  const projetLabelById = new Map((projets ?? []).map((p) => [p.id, p.nom_code || p.nom]));

  const jour = bookingId && UUID.test(bookingId) ? await lireJour(supabase, figurantId, bookingId, accessibleIds) : undefined;

  return {
    jour,
    id: figurant.id,
    prenom: figurant.prenom,
    nom: figurant.nom,
    ville: figurant.ville,
    telephone: figurant.telephone,
    email: figurant.email,
    portraitUrl,
    bookings: (bookingsRaw ?? []).map((b) => ({
      id: b.id,
      date: b.date,
      fonction: b.fonction,
      cachet: b.cachet,
      statut: b.statut,
      projetLabel: b.projets?.nom_code || b.projets?.nom || "Projet",
    })),
    messages: (messagesRaw ?? []).map((m) => ({
      ...m,
      projetLabel: m.projet_id ? projetLabelById.get(m.projet_id) ?? null : null,
    })),
  };
}

// Échanges, envois suivis et pièces jointes du booking ouvert. Rien si le booking n'est pas à cette personne ou si le
// projet n'est pas accessible à ce compte.
async function lireJour(
  supabase: ReturnType<typeof createAdminClient>,
  figurantId: string,
  bookingId: string,
  accessibleIds: string[] | null
): Promise<PreviewJour | undefined> {
  const { data: booking } = await supabase
    .from("bookings")
    .select("id, projet_id, date, figurant_id, projets(nom, nom_code)")
    .eq("id", bookingId)
    .maybeSingle<{ id: string; projet_id: string; date: string; figurant_id: string; projets: { nom: string; nom_code: string | null } | null }>();
  if (!booking || booking.figurant_id !== figurantId) return undefined;
  if (accessibleIds !== null && !accessibleIds.includes(booking.projet_id)) return undefined;
  const projetLabel = booking.projets?.nom_code || booking.projets?.nom || null;

  const [{ data: messages }, { data: envois }, { data: journee }] = await Promise.all([
    supabase
      .from("figurant_messages")
      .select("*")
      .eq("figurant_id", figurantId)
      .or(`booking_id.eq.${booking.id},projet_id.eq.${booking.projet_id}`)
      .order("created_at", { ascending: false })
      .limit(MESSAGES_LIMIT)
      .returns<FigurantMessage[]>(),
    supabase
      .from("envoi_destinataires")
      .select("id, envoye_le, accuse_le, erreur, envois!inner(titre, canal, projet_id, date)")
      .eq("figurant_id", figurantId)
      .eq("envois.projet_id", booking.projet_id)
      .or(`booking_id.eq.${booking.id},booking_id.is.null`)
      .returns<{ id: string; envoye_le: string | null; accuse_le: string | null; erreur: string | null; envois: { titre: string; canal: "email" | "texto"; projet_id: string; date: string | null } }[]>(),
    supabase.from("journees").select("id").eq("projet_id", booking.projet_id).eq("date", booking.date).maybeSingle(),
  ]);
  const { data: pieces } = journee
    ? await supabase
        .from("pieces_jointes")
        .select("id, nom")
        .eq("journee_id", journee.id)
        .gt("expire_le", new Date().toISOString())
        .order("ordre")
    : { data: [] as { id: string; nom: string }[] };

  return {
    messages: (messages ?? []).map((m) => ({ ...m, projetLabel })),
    // Envois de ce booking, ou envois du projet sans booking précis faits pour cette date.
    envois: (envois ?? [])
      .filter((e) => e.envois.date === null || e.envois.date === booking.date)
      .sort((a, b) => (b.envoye_le ?? "").localeCompare(a.envoye_le ?? ""))
      .map((e) => ({ id: e.id, titre: e.envois.titre, canal: e.envois.canal, envoyeLe: e.envoye_le, accuseLe: e.accuse_le, erreur: e.erreur })),
    pieces: pieces ?? [],
  };
}
