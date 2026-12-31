"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkProjetAccess, getCurrentProfile } from "@/lib/auth/session";
import { recordFigurantMessage } from "@/lib/candidats/messaging";
import { annonceValide } from "@/lib/bookings/annonce-regles";

async function projetDeLEnvoi(envoiId: string) {
  const { data } = await createAdminClient().from("envois").select("projet_id").eq("id", envoiId).maybeSingle();
  return data?.projet_id ?? null;
}

// Crée l'envoi (nommé) et ses destinataires ; renvoie le lien « Bien reçu »
// de chacun pour personnaliser les messages avant l'envoi.
export async function creerEnvoi(params: {
  projetId: string;
  date: string;
  titre: string;
  sujet: string;
  corps: string;
  canal: "email" | "texto";
  avecAccuse: boolean;
  // `annonce` : l'heure ou le lieu que ce message donne à la personne (convocation décalée ou modifiée). Une fois le
  // message parti, c'est ce qu'elle sait : sa carte ne signale plus de changement.
  destinataires: { figurantId: string; bookingId: string | null; annonce?: { heure?: string; lieu?: string } }[];
}): Promise<{ error?: string; envoiId?: string; tokens?: Record<string, { id: string; token: string }> }> {
  const accessError = await checkProjetAccess(params.projetId);
  if (accessError) return { error: accessError };
  const titre = params.titre.trim();
  if (!titre) return { error: "Donne un nom à ce message (ex. Parking, Horaire avancé)." };
  if (!params.corps.trim()) return { error: "Le message est vide." };
  if (params.destinataires.length === 0) return { error: "Aucun destinataire." };

  const profile = await getCurrentProfile();
  const supabase = createAdminClient();
  const { data: envoi, error } = await supabase
    .from("envois")
    .insert({
      projet_id: params.projetId,
      date: params.date,
      titre: titre.slice(0, 80),
      sujet: params.sujet,
      corps: params.corps,
      canal: params.canal,
      avec_accuse: params.avecAccuse,
      created_by: profile?.id ?? null,
    })
    .select("id")
    .single();
  if (error || !envoi) return { error: "Envoi impossible à créer, réessaie." };

  const { data: lignes, error: errLignes } = await supabase
    .from("envoi_destinataires")
    .insert(params.destinataires.map((d) => ({ envoi_id: envoi.id, figurant_id: d.figurantId, booking_id: d.bookingId, annonce: annonceValide(d.annonce) })))
    .select("id, figurant_id, token");
  if (errLignes) {
    const { error: cleanupError } = await supabase.from("envois").delete().eq("id", envoi.id);
    if (cleanupError) {
      revalidatePath("/bookings/documents");
      return { error: "Le suivi a été créé, mais les destinataires et son nettoyage ont échoué. Vérifie le suivi avant de réessayer." };
    }
    return { error: "Destinataires impossibles à enregistrer, réessaie." };
  }

  return {
    envoiId: envoi.id,
    tokens: Object.fromEntries((lignes ?? []).map((l) => [l.figurant_id, { id: l.id, token: l.token }])),
  };
}

// Envoie (ou relance) par email un paquet de destinataires d'un envoi,
// chacun avec son texte personnalisé ; trace dans l'historique du profil.
export async function envoyerEnvoiEmail(
  envoiId: string,
  items: { destinataireId: string; figurantId: string; bookingId: string | null; email: string | null; sujet: string; corps: string }[],
  relance = false,
  // Fichiers joints au premier envoi (jamais aux relances, qui ne sont que des rappels).
  pieceIds: string[] = []
): Promise<{ error?: string; envoyes: number; echecs: number }> {
  const projetId = await projetDeLEnvoi(envoiId);
  if (!projetId) return { error: "Envoi introuvable.", envoyes: 0, echecs: 0 };
  const accessError = await checkProjetAccess(projetId);
  if (accessError) return { error: accessError, envoyes: 0, echecs: 0 };

  if (!Array.isArray(items) || items.length === 0 || items.length > 500 || new Set(items.map((it) => it.destinataireId)).size !== items.length) {
    return { error: "Sélection de destinataires invalide.", envoyes: 0, echecs: 0 };
  }
  const supabase = createAdminClient();
  const { data: destinataires, error: destinatairesError } = await supabase
    .from("envoi_destinataires")
    .select("id, figurant_id, booking_id, envoye_le")
    .eq("envoi_id", envoiId)
    .in("id", items.map((it) => it.destinataireId));
  if (destinatairesError || !destinataires || destinataires.length !== items.length || items.some((it) => {
    const d = destinataires.find((row) => row.id === it.destinataireId);
    return !d || d.figurant_id !== it.figurantId || d.booking_id !== it.bookingId || (!relance && !!d.envoye_le);
  })) {
    return { error: "Impossible de vérifier tous les destinataires ou certains sont déjà envoyés. Aucun email envoyé pour ce lot.", envoyes: 0, echecs: 0 };
  }
  let envoyes = 0;
  let echecs = 0;
  for (const it of items) {
    if (!it.email) {
      const { error: suiviError } = await supabase.from("envoi_destinataires").update({ erreur: "Pas d'email" }).eq("id", it.destinataireId).eq("envoi_id", envoiId);
      echecs += 1;
      if (suiviError) return { error: "Suivi impossible à enregistrer. Vérifie les envois avant de réessayer.", envoyes, echecs };
      continue;
    }
    const res = await recordFigurantMessage({
      figurantId: it.figurantId,
      corps: it.corps,
      categorie: "libre",
      email: it.email,
      subject: it.sujet,
      projetId,
      bookingId: it.bookingId,
      pieceIds: relance ? [] : pieceIds,
    });
    const maintenant = new Date().toISOString();
    if (res.error) {
      echecs += 1;
      const { error: suiviError } = await supabase.from("envoi_destinataires").update({ erreur: res.error }).eq("id", it.destinataireId).eq("envoi_id", envoiId);
      if (suiviError) return { error: "Message possiblement enregistré, mais son suivi a échoué. Vérifie avant de réessayer.", envoyes, echecs };
      continue;
    }
    envoyes += 1;
    if (relance) {
      const { data: ligne, error: lectureError } = await supabase.from("envoi_destinataires").select("relances").eq("id", it.destinataireId).eq("envoi_id", envoiId).maybeSingle();
      if (lectureError || !ligne) return { error: "Email envoyé mais suivi impossible à vérifier. Vérifie avant de réessayer.", envoyes, echecs };
      const { error: suiviError } = await supabase
        .from("envoi_destinataires")
        .update({ relances: (ligne?.relances ?? 0) + 1, derniere_relance_le: maintenant, erreur: null })
        .eq("id", it.destinataireId)
        .eq("envoi_id", envoiId);
      if (suiviError) return { error: "Email envoyé mais suivi non enregistré. Vérifie avant de réessayer.", envoyes, echecs };
    } else {
      const { error: suiviError } = await supabase
        .from("envoi_destinataires")
        .update({ envoye_le: maintenant, erreur: null })
        .eq("id", it.destinataireId)
        .eq("envoi_id", envoiId);
      if (suiviError) return { error: "Email envoyé mais suivi non enregistré. Vérifie avant de réessayer.", envoyes, echecs };
    }
  }
  revalidatePath("/bookings/documents");
  return { envoyes, echecs };
}

// Textos : mis en file (relais Mac) ou partis depuis l'iPhone — on note la
// date d'envoi (ou la relance) des destinataires concernés.
export async function marquerEnvoiTextos(
  envoiId: string,
  destinataireIds: string[],
  relance = false
): Promise<{ error?: string }> {
  const projetId = await projetDeLEnvoi(envoiId);
  if (!projetId) return { error: "Envoi introuvable." };
  const accessError = await checkProjetAccess(projetId);
  if (accessError) return { error: accessError };
  if (!Array.isArray(destinataireIds) || new Set(destinataireIds).size !== destinataireIds.length) return { error: "Sélection de destinataires invalide." };
  if (destinataireIds.length === 0) return {};
  const supabase = createAdminClient();
  const maintenant = new Date().toISOString();
  if (relance) {
    const { data: lignes, error: lectureError } = await supabase.from("envoi_destinataires").select("id, relances").in("id", destinataireIds).eq("envoi_id", envoiId);
    if (lectureError || !lignes || lignes.length !== destinataireIds.length) return { error: "Impossible de vérifier tous les destinataires des relances." };
    for (const l of lignes) {
      const { error } = await supabase.from("envoi_destinataires").update({ relances: l.relances + 1, derniere_relance_le: maintenant }).eq("id", l.id).eq("envoi_id", envoiId);
      if (error) {
        revalidatePath("/bookings/documents");
        return { error: "Le suivi des relances est incomplet." };
      }
    }
  } else {
    const { error } = await supabase.from("envoi_destinataires").update({ envoye_le: maintenant, erreur: null }).in("id", destinataireIds).eq("envoi_id", envoiId);
    if (error) return { error: "Le suivi des textos n’a pas pu être enregistré." };
  }
  revalidatePath("/bookings/documents");
  return {};
}

// Réception confirmée à la main (ex. la personne a répondu par téléphone),
// ou annulée.
export async function marquerRecu(destinataireId: string, recu: boolean): Promise<{ error?: string }> {
  const supabase = createAdminClient();
  const { data: ligne, error: lookupError } = await supabase.from("envoi_destinataires").select("envoi_id").eq("id", destinataireId).maybeSingle();
  if (lookupError) return { error: "Impossible de vérifier le destinataire." };
  if (!ligne) return { error: "Introuvable." };
  const projetId = await projetDeLEnvoi(ligne.envoi_id);
  if (!projetId) return { error: "Impossible de vérifier le projet de cet envoi." };
  const accessError = await checkProjetAccess(projetId);
  if (accessError) return { error: accessError };
  const { error } = await supabase
    .from("envoi_destinataires")
    .update({ accuse_le: recu ? new Date().toISOString() : null })
    .eq("id", destinataireId);
  if (error) return { error: "Impossible de modifier la confirmation de réception." };
  revalidatePath("/bookings/documents");
  return {};
}

export async function supprimerEnvoi(envoiId: string): Promise<{ error?: string }> {
  const projetId = await projetDeLEnvoi(envoiId);
  if (!projetId) return { error: "Envoi introuvable." };
  const accessError = await checkProjetAccess(projetId);
  if (accessError) return { error: accessError };
  const { error } = await createAdminClient().from("envois").delete().eq("id", envoiId);
  if (error) return { error: "Impossible de supprimer ce suivi." };
  revalidatePath("/bookings/documents");
  return {};
}

// Page publique /recu/<token> : la personne confirme avoir bien reçu le
// message (un clic, sans compte).
export async function confirmerReception(token: string): Promise<{ error?: string }> {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return { error: "Lien invalide." };
  const supabase = createAdminClient();
  const { data: ligne, error: lookupError } = await supabase.from("envoi_destinataires").select("id, accuse_le").eq("token", token).maybeSingle();
  if (lookupError) return { error: "Impossible de vérifier le lien. Réessaie." };
  if (!ligne) return { error: "Lien invalide ou expiré." };
  if (!ligne.accuse_le) {
    const { error } = await supabase.from("envoi_destinataires").update({ accuse_le: new Date().toISOString() }).eq("id", ligne.id);
    if (error) return { error: "Impossible d’enregistrer la confirmation. Réessaie." };
  }
  return {};
}
