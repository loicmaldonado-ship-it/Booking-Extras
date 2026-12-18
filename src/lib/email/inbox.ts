import "server-only";
import { lireParLots } from "@/lib/supabase/par-lots";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { createAdminClient } from "@/lib/supabase/admin";
import { AVERTISSEMENT_EXPEDITEUR } from "@/lib/email/authentification";
import { identifiantMailValide } from "@/lib/email/reponse";

// Heuristique par mots-clés uniquement — un simple indice affiché à l'écran,
// jamais utilisé pour changer automatiquement un statut de booking.
const POSITIVE_WORDS = [
  "oui",
  "ok",
  "d'accord",
  "daccord",
  "present",
  "presente",
  "je viens",
  "confirme",
  "dispo",
  "disponible",
  "ca marche",
  "parfait",
  "banco",
  "avec plaisir",
];
const NEGATIVE_WORDS = [
  "non",
  "indispo",
  "indisponible",
  "empech",
  "annule",
  "impossible",
  "pas possible",
  "desole",
  "ne peux pas",
  "ne pourrai pas",
];

function normalize(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

export type Sentiment = "positif" | "negatif" | null;

export function guessSentiment(text: string): Sentiment {
  // Expéditeur non vérifié : pas d'indice « oui / non », la personne doit être recontactée.
  if (text.startsWith(AVERTISSEMENT_EXPEDITEUR)) return null;
  const n = normalize(text);
  const hasPositive = POSITIVE_WORDS.some((w) => n.includes(w));
  const hasNegative = NEGATIVE_WORDS.some((w) => n.includes(w));
  if (hasNegative && !hasPositive) return "negatif";
  if (hasPositive && !hasNegative) return "positif";
  return null;
}

export type InboxReply = {
  messageId: string;
  figurantId: string;
  prenom: string;
  nom: string;
  email: string;
  sujet: string | null;
  corps: string;
  // Heure d'arrivée de la réponse (affichée dans la fenêtre de la bulle).
  recuLe: string;
  // Arrivée par mail : la réponse écrite sur le site partira rattachée à ce mail (même conversation).
  parMail: boolean;
  sentiment: Sentiment;
};

// Toutes les réponses de figurants pas encore "effacées" (reviewed_at nul) —
// s'accumulent au fil des vérifications successives jusqu'à ce qu'on les
// efface explicitement via clearUnreviewedReplies(). figurantIds : seulement
// ces personnes (celles bookées dans la journée affichée).
export async function getUnreviewedReplies(projetId?: string | null, figurantIds?: string[]): Promise<InboxReply[]> {
  if (figurantIds && figurantIds.length === 0) return [];
  const supabase = createAdminClient();
  type Ligne = { id: string; corps: string; sujet: string | null; figurant_id: string; created_at: string; mail_message_id: string | null; figurants: { id: string; prenom: string; nom: string; email: string | null } | null };
  const lire = (lot: string[] | null, from: number, to: number) => {
    let query = supabase
      .from("figurant_messages")
      .select("id, corps, sujet, figurant_id, created_at, mail_message_id, figurants(id, prenom, nom, email)")
      .eq("sender", "figurant")
      .is("reviewed_at", null);
    // Une réponse sans projet (héritage impossible, ex. mail hors-sujet capté
    // par l'IMAP) reste visible partout plutôt que de disparaître ; sinon on
    // ne montre que celles héritées du projet actuellement consulté.
    if (projetId) query = query.or(`projet_id.is.null,projet_id.eq.${projetId}`);
    if (lot) query = query.in("figurant_id", lot);
    return query.order("created_at", { ascending: false }).order("id").range(from, to).returns<Ligne[]>();
  };
  // Par lots (voir par-lots.ts) : la liste était coupée à 500 personnes, déjà trop pour une seule requête.
  const { data: lignes } = figurantIds
    ? await lireParLots<Ligne>(figurantIds, (lot, from, to) => lire(lot, from, to))
    : await fetchAll<Ligne>((from, to) => lire(null, from, to));
  const data = lignes.sort((a, b) => b.created_at.localeCompare(a.created_at));

  return data
    .filter((m) => m.figurants)
    .map((m) => ({
      messageId: m.id,
      figurantId: m.figurant_id,
      prenom: m.figurants!.prenom,
      nom: m.figurants!.nom,
      email: m.figurants!.email ?? "",
      sujet: m.sujet,
      corps: m.corps,
      recuLe: m.created_at,
      parMail: identifiantMailValide(m.mail_message_id),
      sentiment: guessSentiment(m.corps),
    }));
}

// Efface seulement les réponses affichées (celles de la journée).
export async function clearUnreviewedReplies(messageIds: string[]) {
  if (messageIds.length === 0) return {};
  const supabase = createAdminClient();
  const { error } = await supabase
    .from("figurant_messages")
    .update({ reviewed_at: new Date().toISOString() })
    .eq("sender", "figurant")
    .is("reviewed_at", null)
    .in("id", messageIds.slice(0, 500));
  return error ? { error: "Les réponses n'ont pas pu être effacées ; réessaie." } : {};
}

// Personnes bookées sur ce projet, toutes dates confondues.
export async function figurantsDuProjet(projetId: string): Promise<string[]> {
  const { data } = await createAdminClient().from("bookings").select("figurant_id").eq("projet_id", projetId);
  return [...new Set((data ?? []).map((b) => b.figurant_id))];
}

// Personnes bookées sur cette journée du projet.
export async function figurantsDeLaJournee(projetId: string, date: string): Promise<string[]> {
  const { data } = await createAdminClient()
    .from("bookings")
    .select("figurant_id")
    .eq("projet_id", projetId)
    .eq("date", date);
  return [...new Set((data ?? []).map((b) => b.figurant_id))];
}
