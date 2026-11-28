import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkProjetAccess, getCurrentProfile } from "@/lib/auth/session";
import { equipesModeles } from "@/lib/templates/equipe";
import { PIECES_DUREE_JOURS, PIECES_EMAIL_MAX_OCTETS, type PieceJointe } from "./types";

export const BUCKET_PIECES = "pieces-messages";
const COLONNES = "id, nom, mime, taille, token, chemin, expire_le";
type Ligne = PieceJointe & { chemin: string };

function nettoyer(l: Ligne): PieceJointe {
  return { id: l.id, nom: l.nom, mime: l.mime, taille: l.taille, token: l.token, expire_le: l.expire_le };
}

// Pièces d'un modèle, par id de modèle (le droit de lecture du modèle est vérifié par l'appelant ou ici).
export async function piecesDesModeles(templateIds: string[]): Promise<Record<string, PieceJointe[]>> {
  if (templateIds.length === 0) return {};
  const { data } = await createAdminClient()
    .from("pieces_jointes")
    .select(`template_id, ${COLONNES}`)
    .in("template_id", templateIds)
    .gt("expire_le", new Date().toISOString())
    .order("ordre")
    .order("created_at")
    .returns<(Ligne & { template_id: string })[]>();
  const res: Record<string, PieceJointe[]> = {};
  for (const l of data ?? []) (res[l.template_id] ??= []).push(nettoyer(l));
  return res;
}

export async function piecesDesJournees(journeeIds: string[]): Promise<Record<string, PieceJointe[]>> {
  if (journeeIds.length === 0) return {};
  const { data } = await createAdminClient()
    .from("pieces_jointes")
    .select(`journee_id, ${COLONNES}`)
    .in("journee_id", journeeIds)
    .gt("expire_le", new Date().toISOString())
    .order("ordre")
    .order("created_at")
    .returns<(Ligne & { journee_id: string })[]>();
  const res: Record<string, PieceJointe[]> = {};
  for (const l of data ?? []) (res[l.journee_id] ??= []).push(nettoyer(l));
  return res;
}

// Droit d'agir sur la cible d'une pièce : modèle de son équipe, ou journée d'un projet accessible.
export async function verifierCible(
  cible: { templateId?: string | null; journeeId?: string | null }
): Promise<{ error?: string }> {
  const profile = await getCurrentProfile();
  if (!profile) return { error: "Non autorisé." };
  const admin = createAdminClient();
  if (cible.templateId) {
    const { ecriture, lecture } = await equipesModeles(profile);
    const { data } = await admin.from("message_templates").select("equipe_id").eq("id", cible.templateId).maybeSingle();
    if (!data || !data.equipe_id || !lecture.includes(data.equipe_id) || !ecriture) return { error: "Modèle introuvable." };
    return {};
  }
  if (cible.journeeId) {
    const { data } = await admin.from("journees").select("projet_id").eq("id", cible.journeeId).maybeSingle();
    if (!data) return { error: "Journée introuvable." };
    const refus = await checkProjetAccess(data.projet_id);
    return refus ? { error: refus } : {};
  }
  return { error: "Cible manquante." };
}

// Pièces demandées pour un envoi : seules celles d'un modèle visible par ce compte ou d'une journée du projet.
export async function piecesPourEnvoi(ids: string[], projetId: string | null): Promise<{ error?: string; pieces: (PieceJointe & { chemin: string })[] }> {
  if (ids.length === 0) return { pieces: [] };
  const profile = await getCurrentProfile();
  if (!profile) return { error: "Non autorisé.", pieces: [] };
  const admin = createAdminClient();
  const { data } = await admin
    .from("pieces_jointes")
    .select(`${COLONNES}, template_id, journee_id`)
    .in("id", ids)
    .gt("expire_le", new Date().toISOString())
    .returns<(Ligne & { template_id: string | null; journee_id: string | null })[]>();
  if (!data || data.length !== new Set(ids).size) return { error: "Pièce jointe introuvable.", pieces: [] };
  const { lecture } = await equipesModeles(profile);
  const modeles = data.filter((l) => l.template_id).map((l) => l.template_id as string);
  const journees = data.filter((l) => l.journee_id).map((l) => l.journee_id as string);
  if (modeles.length) {
    const { data: t } = await admin.from("message_templates").select("id, equipe_id").in("id", modeles);
    const ok = new Set((t ?? []).filter((x) => x.equipe_id === null || lecture.includes(x.equipe_id)).map((x) => x.id));
    if (modeles.some((m) => !ok.has(m))) return { error: "Pièce jointe introuvable.", pieces: [] };
  }
  if (journees.length) {
    const { data: j } = await admin.from("journees").select("id, projet_id").in("id", journees);
    const ok = new Set((j ?? []).filter((x) => !projetId || x.projet_id === projetId).map((x) => x.id));
    if (journees.some((x) => !ok.has(x))) return { error: "Pièce jointe introuvable.", pieces: [] };
  }
  return { pieces: ids.map((id) => data.find((l) => l.id === id)).filter((l): l is NonNullable<typeof l> => !!l) };
}

// Télécharge les fichiers pour les joindre à un mail. Si le total est trop gros, renvoie `enLiens` à la place.
export async function chargerPourEmail(
  pieces: { nom: string; chemin: string; taille: number }[]
): Promise<{ attachments?: { filename: string; content: Buffer }[]; enLiens?: boolean; error?: string }> {
  if (pieces.length === 0) return {};
  if (pieces.reduce((s, p) => s + p.taille, 0) > PIECES_EMAIL_MAX_OCTETS) return { enLiens: true };
  const admin = createAdminClient();
  const attachments: { filename: string; content: Buffer }[] = [];
  for (const p of pieces) {
    const { data, error } = await admin.storage.from(BUCKET_PIECES).download(p.chemin);
    if (error || !data) return { error: `Pièce jointe « ${p.nom} » indisponible.` };
    attachments.push({ filename: p.nom, content: Buffer.from(await data.arrayBuffer()) });
  }
  return { attachments };
}

// Après un envoi : la pièce reste disponible 21 jours de plus (jamais moins qu'avant).
export async function prolongerPieces(ids: string[]) {
  if (ids.length === 0) return;
  const admin = createAdminClient();
  const limite = new Date(Date.now() + PIECES_DUREE_JOURS * 24 * 3600 * 1000).toISOString();
  await admin.from("pieces_jointes").update({ expire_le: limite }).in("id", ids).lt("expire_le", limite);
}

// Pièces de la convocation de la journée de chaque booking (identiques pour tous les bookings d'une même journée).
export async function piecesParBookings(bookingIds: string[]): Promise<Map<string, string[]>> {
  const res = new Map<string, string[]>();
  if (bookingIds.length === 0) return res;
  const admin = createAdminClient();
  const { data: bookings } = await admin.from("bookings").select("id, date, projet_id").in("id", bookingIds);
  const projets = Array.from(new Set((bookings ?? []).map((b) => b.projet_id)));
  const { data: journees } = projets.length ? await admin.from("journees").select("id, projet_id, date").in("projet_id", projets) : { data: [] };
  const pieces = await piecesDesJournees((journees ?? []).map((j) => j.id));
  for (const b of bookings ?? []) {
    const j = (journees ?? []).find((x) => x.projet_id === b.projet_id && x.date === b.date);
    res.set(b.id, j ? (pieces[j.id] ?? []).map((p) => p.id) : []);
  }
  return res;
}
