"use server";

import { sortiesDuProjet } from "@/lib/bookings/sorties";
import { cleSortie } from "@/lib/bookings/sorties-regles";
import { createAdminClient } from "@/lib/supabase/admin";
import { createNotification } from "@/lib/notifications/create";
import { validateImageUpload } from "@/lib/media/validate-upload";
import { sendPushToFigurant } from "@/lib/push/send";
import { nomComplet } from "@/lib/noms";
import { formatDateShort } from "@/lib/format-date";
import { BUCKET_TENUES, demandeParJeton, projetParLienCostume } from "./data";
import { PHOTOS_MAX, type StatutPhotoTenue } from "./types";

// Propositions de tenues — côté sans compte. Deux portes, revérifiées à chaque appel :
//  - le lien personnel de la personne (jeton de SA demande) : elle ne touche qu'à ses propres photos et à son fil ;
//  - le lien de l'équipe costume (partage_liens type « tenues ») : elle ne touche qu'aux demandes de CE projet.

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUTS: StatutPhotoTenue[] = ["a_voir", "validee", "a_revoir"];
const MAX_OCTETS_PHOTO = 10 * 1024 * 1024;
const MESSAGES_PAR_JOUR = 30;

function lienEquipe(projetId: string, date: string) {
  return `/bookings/documents?projet_id=${projetId}&date=${date}&onglet=tenues`;
}

function nettoyerNom(nom: unknown): string {
  return String(nom ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
}

// ---------- Côté figurant·e (lien personnel) ----------

export async function deposerPhotoTenue(token: string, formData: FormData): Promise<{ error?: string }> {
  const demande = await demandeParJeton(token);
  if (!demande) return { error: "Ce lien n'est plus actif." };
  if (demande.close) return { error: "L'équipe a clos cette demande : tu ne peux plus déposer de photo." };
  const fichier = formData.get("photo");
  if (!(fichier instanceof File)) return { error: "Choisis une photo." };
  const valide = await validateImageUpload(fichier, MAX_OCTETS_PHOTO);
  if (valide.error) return { error: valide.error };
  const legende = String(formData.get("legende") ?? "").replace(/\s+/g, " ").trim().slice(0, 300) || null;

  const supabase = createAdminClient();
  const { count } = await supabase.from("tenue_photos").select("id", { count: "exact", head: true }).eq("demande_id", demande.id);
  if ((count ?? 0) >= PHOTOS_MAX) return { error: `${PHOTOS_MAX} photos au maximum. Retire une photo avant d'en ajouter une autre.` };

  const chemin = `${demande.projet_id}/${demande.id}/${crypto.randomUUID()}.${valide.extension}`;
  const { error: envoiError } = await supabase.storage.from(BUCKET_TENUES).upload(chemin, fichier, { contentType: valide.mimeType, upsert: false });
  if (envoiError) return { error: "Envoi de la photo impossible. Réessaie." };
  const { error } = await supabase
    .from("tenue_photos")
    .insert({ demande_id: demande.id, projet_id: demande.projet_id, storage_path: chemin, legende });
  if (error) {
    await supabase.storage.from(BUCKET_TENUES).remove([chemin]);
    return { error: "Enregistrement de la photo impossible. Réessaie." };
  }

  // Une seule notification à l'équipe : quand le minimum demandé est atteint.
  if ((count ?? 0) + 1 === demande.minimum) {
    const nom = demande.figurants ? nomComplet(demande.figurants) : "Une personne";
    await createNotification("partage", `🧥 ${nom} a déposé ses ${demande.minimum} propositions de tenues (${formatDateShort(demande.date)})`, {
      projetId: demande.projet_id,
      figurantId: demande.figurant_id,
      lien: lienEquipe(demande.projet_id, demande.date),
    });
  }
  return {};
}

// La personne peut retirer une photo tant qu'elle n'a pas été validée.
export async function retirerPhotoTenue(token: string, photoId: string): Promise<{ error?: string }> {
  const demande = await demandeParJeton(token);
  if (!demande) return { error: "Ce lien n'est plus actif." };
  if (demande.close) return { error: "L'équipe a clos cette demande." };
  if (!UUID_RE.test(photoId)) return { error: "Photo introuvable." };
  const supabase = createAdminClient();
  const { data: photo } = await supabase
    .from("tenue_photos")
    .select("id, storage_path, statut")
    .eq("id", photoId)
    .eq("demande_id", demande.id)
    .maybeSingle();
  if (!photo) return { error: "Photo introuvable." };
  if (photo.statut === "validee") return { error: "Cette photo a été validée : elle ne peut plus être retirée." };
  const { error } = await supabase.from("tenue_photos").delete().eq("id", photo.id);
  if (error) return { error: "Suppression impossible." };
  await supabase.storage.from(BUCKET_TENUES).remove([photo.storage_path]);
  return {};
}

export async function ecrireFigurantTenue(token: string, corps: string): Promise<{ error?: string }> {
  const demande = await demandeParJeton(token);
  if (!demande) return { error: "Ce lien n'est plus actif." };
  const texte = String(corps ?? "").trim();
  if (!texte || texte.length > 2000) return { error: "Message vide ou trop long (2000 caractères maximum)." };
  const supabase = createAdminClient();
  const depuis = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await supabase
    .from("tenue_messages")
    .select("id", { count: "exact", head: true })
    .eq("demande_id", demande.id)
    .eq("auteur", "figurant")
    .gte("created_at", depuis);
  if ((count ?? 0) >= MESSAGES_PAR_JOUR) return { error: "Trop de messages aujourd'hui. Réessaie demain." };
  const nom = demande.figurants ? nomComplet(demande.figurants) : null;
  const { error } = await supabase
    .from("tenue_messages")
    .insert({ demande_id: demande.id, projet_id: demande.projet_id, auteur: "figurant", nom, corps: texte });
  if (error) return { error: "Envoi impossible. Réessaie." };
  await createNotification("partage", `🧥 ${nom ?? "Une personne"} a écrit au sujet de ses tenues (${formatDateShort(demande.date)})`, {
    projetId: demande.projet_id,
    figurantId: demande.figurant_id,
    lien: lienEquipe(demande.projet_id, demande.date),
  });
  return {};
}

// ---------- Côté équipe costume (lien partagé du projet) ----------

export async function avisPhotoCostume(
  lienToken: string,
  photoId: string,
  statut: StatutPhotoTenue,
  avis: string,
  nom: string
): Promise<{ error?: string }> {
  const projet = await projetParLienCostume(lienToken);
  if (!projet) return { error: "Ce lien n'est plus actif." };
  if (!UUID_RE.test(photoId) || !STATUTS.includes(statut)) return { error: "Avis invalide." };
  const texte = String(avis ?? "").trim().slice(0, 1000);
  if (statut === "a_revoir" && !texte) return { error: "Dis en quelques mots ce qui ne va pas : la personne le verra." };
  const auteur = nettoyerNom(nom) || "Équipe costume";
  const supabase = createAdminClient();
  const { data: photo } = await supabase.from("tenue_photos").select("id").eq("id", photoId).eq("projet_id", projet.id).maybeSingle();
  if (!photo) return { error: "Photo introuvable." };
  const { error } = await supabase
    .from("tenue_photos")
    .update({
      statut,
      avis: statut === "a_voir" ? null : texte || null,
      avis_par: statut === "a_voir" ? null : auteur,
      traite_le: statut === "a_voir" ? null : new Date().toISOString(),
    })
    .eq("id", photo.id);
  if (error) return { error: "Enregistrement impossible." };
  return {};
}

export async function ecrireCostume(lienToken: string, demandeId: string, corps: string, nom: string): Promise<{ error?: string }> {
  const projet = await projetParLienCostume(lienToken);
  if (!projet) return { error: "Ce lien n'est plus actif." };
  if (!UUID_RE.test(demandeId)) return { error: "Demande introuvable." };
  const texte = String(corps ?? "").trim();
  if (!texte || texte.length > 2000) return { error: "Message vide ou trop long (2000 caractères maximum)." };
  const supabase = createAdminClient();
  const { data: demande } = await supabase
    .from("tenue_demandes")
    .select("id, figurant_id, token, date")
    .eq("id", demandeId)
    .eq("projet_id", projet.id)
    .maybeSingle();
  if (!demande) return { error: "Demande introuvable." };
  // Annulé·e, désisté·e ou retiré·e de la journée : l'équipe costume ne lui écrit plus.
  const sorties = await sortiesDuProjet(projet.id);
  if (sorties.parCle.has(cleSortie(demande.figurant_id, demande.date))) return { error: "Cette personne ne vient plus ce jour-là : ne plus la contacter." };
  const depuis = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await supabase
    .from("tenue_messages")
    .select("id", { count: "exact", head: true })
    .eq("projet_id", projet.id)
    .eq("auteur", "costume")
    .gte("created_at", depuis);
  if ((count ?? 0) >= 300) return { error: "Trop de messages aujourd'hui. Réessaie demain." };
  const { error } = await supabase
    .from("tenue_messages")
    .insert({ demande_id: demande.id, projet_id: projet.id, auteur: "costume", nom: nettoyerNom(nom) || "Équipe costume", corps: texte });
  if (error) return { error: "Envoi impossible." };
  await sendPushToFigurant(demande.figurant_id, {
    title: "Booking Extras — Tes tenues",
    body: "L'équipe costume t'a écrit au sujet de tes propositions de tenues.",
    url: `/tenues/${demande.token}`,
  }).catch(() => {});
  return {};
}
