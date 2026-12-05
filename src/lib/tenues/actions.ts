"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkProjetAccess, getCurrentProfile } from "@/lib/auth/session";
import { validateImageUpload } from "@/lib/media/validate-upload";
import { recordFigurantMessage } from "@/lib/candidats/messaging";
import { sendPushToFigurant } from "@/lib/push/send";
import { getSiteOrigin } from "@/lib/partage/data";
import { getProjetSignatureOrOwnerName } from "@/lib/projets/signature";
import { projetNomPublic } from "@/lib/projets/types";
import { formatDateLong } from "@/lib/format-date";
import { formatPrenom, nomComplet } from "@/lib/noms";
import { BUCKET_TENUES, demandesDuProjet, moodboard } from "./data";
import { MINIMUM_DEFAUT, type DemandeTenue, type ImageMoodboard, type StatutPhotoTenue } from "./types";

// Propositions de tenues — côté équipe (compte connecté, accès au projet vérifié à chaque appel).

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const STATUTS: StatutPhotoTenue[] = ["a_voir", "validee", "a_revoir"];
// Envoi : 25 personnes par appel au plus (l'écran envoie la sélection par paquets et affiche l'avancement).
const ENVOI_MAX = 25;

function revalider() {
  revalidatePath("/bookings/documents");
}

export async function getTenuesJournee(
  projetId: string,
  date: string
): Promise<{ demandes: DemandeTenue[]; moodboard: ImageMoodboard[]; lienCostume: string | null; origin: string } | { error: string }> {
  if (!UUID_RE.test(projetId) || !DATE_RE.test(date)) return { error: "Journée invalide." };
  const refus = await checkProjetAccess(projetId);
  if (refus) return { error: refus };
  const supabase = createAdminClient();
  const [demandes, images, { data: lien }, origin] = await Promise.all([
    demandesDuProjet(projetId, date),
    moodboard(projetId, date),
    supabase.from("partage_liens").select("token").eq("projet_id", projetId).eq("type", "tenues").maybeSingle(),
    getSiteOrigin(),
  ]);
  return { demandes, moodboard: images, lienCostume: lien?.token ?? null, origin };
}

// Envoie la demande (message + lien personnel) aux personnes bookées choisies. Une personne déjà sollicitée garde son
// lien et ses photos : la demande est simplement rouverte et le message renvoyé.
export async function demanderTenues(
  projetId: string,
  date: string,
  bookingIds: string[],
  consigne: string,
  minimum = MINIMUM_DEFAUT
): Promise<{ envoyes: number; sansEmail: number; echecs: string[]; error?: string }> {
  const vide = { envoyes: 0, sansEmail: 0, echecs: [] as string[] };
  if (!UUID_RE.test(projetId) || !DATE_RE.test(date)) return { ...vide, error: "Journée invalide." };
  if (!Array.isArray(bookingIds) || bookingIds.length === 0) return { ...vide, error: "Choisis au moins une personne." };
  if (bookingIds.length > ENVOI_MAX || !bookingIds.every((id) => typeof id === "string" && UUID_RE.test(id))) {
    return { ...vide, error: "Sélection invalide." };
  }
  const texte = String(consigne ?? "").trim();
  if (!texte || texte.length > 2000) return { ...vide, error: "Écris la consigne (2000 caractères maximum)." };
  if (!Number.isInteger(minimum) || minimum < 1 || minimum > 10) return { ...vide, error: "Minimum de photos invalide (1 à 10)." };
  const refus = await checkProjetAccess(projetId);
  if (refus) return { ...vide, error: refus };
  const profile = await getCurrentProfile();

  const supabase = createAdminClient();
  const { data: bookings, error: lectureError } = await supabase
    .from("bookings")
    .select("id, projet_id, date, statut, figurant_id, figurants!bookings_figurant_id_fkey(prenom, nom, email)")
    .in("id", bookingIds)
    .returns<{ id: string; projet_id: string; date: string; statut: string; figurant_id: string; figurants: { prenom: string; nom: string; email: string | null } | null }[]>();
  if (lectureError || !bookings || bookings.length !== new Set(bookingIds).size) return { ...vide, error: "Sélection introuvable. Actualise la page." };
  if (bookings.some((b) => b.projet_id !== projetId || b.date !== date)) return { ...vide, error: "La sélection ne correspond pas à cette journée." };
  if (bookings.some((b) => ["annulé", "indisponible", "a_rebooker", "a_annuler"].includes(b.statut))) {
    return { ...vide, error: "La sélection contient une personne annulée ou indisponible. Actualise la page." };
  }

  const [{ data: projet }, signature, origin] = await Promise.all([
    supabase.from("projets").select("nom, confidentiel, nom_code").eq("id", projetId).single(),
    getProjetSignatureOrOwnerName(supabase, projetId),
    getSiteOrigin(),
  ]);
  const nomProjet = projetNomPublic(projet, "notre tournage");
  const jour = formatDateLong(date);

  const resultat = { ...vide };
  for (const b of bookings) {
    const nom = b.figurants ? nomComplet(b.figurants) : "?";
    const { data: demande, error } = await supabase
      .from("tenue_demandes")
      .upsert(
        { projet_id: projetId, figurant_id: b.figurant_id, booking_id: b.id, date, minimum, consigne: texte, close: false, created_by: profile?.id ?? null },
        { onConflict: "projet_id,figurant_id,date" }
      )
      .select("id, token")
      .single();
    if (error || !demande) {
      resultat.echecs.push(`${nom} : demande non créée`);
      continue;
    }
    const lien = `${origin}/tenues/${demande.token}`;
    const corps = [
      `Bonjour ${formatPrenom(b.figurants?.prenom)},`,
      "",
      texte,
      "",
      `Dépose tes photos ici (moodboard sur la même page) : ${lien}`,
      "",
      signature,
    ].join("\n");
    const envoi = await recordFigurantMessage({
      figurantId: b.figurant_id,
      corps,
      categorie: "hmc",
      bookingId: b.id,
      email: b.figurants?.email ?? null,
      subject: `${nomProjet} — tes propositions de tenues pour le ${jour}`,
      projetId,
    });
    if (envoi?.error && !("messageEnregistre" in envoi && envoi.messageEnregistre)) {
      resultat.echecs.push(`${nom} : ${envoi.error}`);
      continue;
    }
    await supabase.from("tenue_demandes").update({ envoyee_le: new Date().toISOString() }).eq("id", demande.id);
    if (envoi?.error) resultat.echecs.push(`${nom} : ${envoi.error}`);
    else if (!b.figurants?.email) resultat.sansEmail += 1;
    else resultat.envoyes += 1;
  }
  revalider();
  return resultat;
}

export async function ajouterImageMoodboard(projetId: string, date: string | null, formData: FormData): Promise<{ error?: string }> {
  if (!UUID_RE.test(projetId) || (date !== null && !DATE_RE.test(date))) return { error: "Journée invalide." };
  const refus = await checkProjetAccess(projetId);
  if (refus) return { error: refus };
  const fichier = formData.get("image");
  if (!(fichier instanceof File)) return { error: "Choisis une image." };
  const valide = await validateImageUpload(fichier, 10 * 1024 * 1024);
  if (valide.error) return { error: valide.error };

  const supabase = createAdminClient();
  const { count } = await supabase.from("tenue_moodboard").select("id", { count: "exact", head: true }).eq("projet_id", projetId);
  if ((count ?? 0) >= 60) return { error: "Moodboard complet (60 images). Retire des images avant d'en ajouter." };
  const chemin = `moodboard/${projetId}/${crypto.randomUUID()}.${valide.extension}`;
  const { error: envoiError } = await supabase.storage.from(BUCKET_TENUES).upload(chemin, fichier, { contentType: valide.mimeType, upsert: false });
  if (envoiError) return { error: "Envoi de l'image impossible. Réessaie." };
  const { error } = await supabase.from("tenue_moodboard").insert({ projet_id: projetId, date, storage_path: chemin });
  if (error) {
    await supabase.storage.from(BUCKET_TENUES).remove([chemin]);
    return { error: "Enregistrement de l'image impossible." };
  }
  revalider();
  return {};
}

export async function retirerImageMoodboard(id: string): Promise<{ error?: string }> {
  if (!UUID_RE.test(id)) return { error: "Image introuvable." };
  const supabase = createAdminClient();
  const { data: image } = await supabase.from("tenue_moodboard").select("projet_id, storage_path").eq("id", id).maybeSingle();
  if (!image) return { error: "Image introuvable." };
  const refus = await checkProjetAccess(image.projet_id);
  if (refus) return { error: refus };
  const { error } = await supabase.from("tenue_moodboard").delete().eq("id", id);
  if (error) return { error: "Suppression impossible." };
  await supabase.storage.from(BUCKET_TENUES).remove([image.storage_path]);
  revalider();
  return {};
}

// L'équipe casting peut aussi valider ou mettre un avertissement (même règle que le lien costume).
export async function avisPhotoEquipe(photoId: string, statut: StatutPhotoTenue, avis: string): Promise<{ error?: string }> {
  if (!UUID_RE.test(photoId) || !STATUTS.includes(statut)) return { error: "Avis invalide." };
  const texte = String(avis ?? "").trim().slice(0, 1000);
  if (statut === "a_revoir" && !texte) return { error: "Dis en quelques mots ce qui ne va pas : la personne le verra." };
  const supabase = createAdminClient();
  const { data: photo } = await supabase.from("tenue_photos").select("projet_id").eq("id", photoId).maybeSingle();
  if (!photo) return { error: "Photo introuvable." };
  const refus = await checkProjetAccess(photo.projet_id);
  if (refus) return { error: refus };
  const profile = await getCurrentProfile();
  const { error } = await supabase
    .from("tenue_photos")
    .update({
      statut,
      avis: statut === "a_voir" ? null : texte || null,
      avis_par: statut === "a_voir" ? null : nomComplet(profile) || "Équipe casting",
      traite_le: statut === "a_voir" ? null : new Date().toISOString(),
    })
    .eq("id", photoId);
  if (error) return { error: "Enregistrement impossible." };
  revalider();
  return {};
}

export async function ecrireEquipe(demandeId: string, corps: string): Promise<{ error?: string }> {
  if (!UUID_RE.test(demandeId)) return { error: "Demande introuvable." };
  const texte = String(corps ?? "").trim();
  if (!texte || texte.length > 2000) return { error: "Message vide ou trop long (2000 caractères maximum)." };
  const supabase = createAdminClient();
  const { data: demande } = await supabase.from("tenue_demandes").select("projet_id, figurant_id, token").eq("id", demandeId).maybeSingle();
  if (!demande) return { error: "Demande introuvable." };
  const refus = await checkProjetAccess(demande.projet_id);
  if (refus) return { error: refus };
  const profile = await getCurrentProfile();
  const { error } = await supabase
    .from("tenue_messages")
    .insert({ demande_id: demandeId, projet_id: demande.projet_id, auteur: "equipe", nom: nomComplet(profile) || "Équipe casting", corps: texte });
  if (error) return { error: "Envoi impossible." };
  await sendPushToFigurant(demande.figurant_id, {
    title: "Booking Extras — Tes tenues",
    body: "L'équipe t'a écrit au sujet de tes propositions de tenues.",
    url: `/tenues/${demande.token}`,
  }).catch(() => {});
  revalider();
  return {};
}

// Clore : la personne ne peut plus déposer ni retirer de photos (les photos et le fil restent visibles).
export async function cloreDemande(demandeId: string, close: boolean): Promise<{ error?: string }> {
  if (!UUID_RE.test(demandeId)) return { error: "Demande introuvable." };
  const supabase = createAdminClient();
  const { data: demande } = await supabase.from("tenue_demandes").select("projet_id").eq("id", demandeId).maybeSingle();
  if (!demande) return { error: "Demande introuvable." };
  const refus = await checkProjetAccess(demande.projet_id);
  if (refus) return { error: refus };
  const { error } = await supabase.from("tenue_demandes").update({ close: !!close }).eq("id", demandeId);
  if (error) return { error: "Enregistrement impossible." };
  revalider();
  return {};
}
