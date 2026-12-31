"use server";

import { getCurrentProfile } from "@/lib/auth/session";
import { communicationsDesactivees } from "@/lib/communications-test";
import { createAdminClient } from "@/lib/supabase/admin";
import { envoyerSurAppareil } from "./equipe";
import { SORTES, endpointAutorise, type Envoi, type ReglagesAppareil, type SorteNotif } from "./equipe-regles";
import { pushConfigure } from "./send";

// Réglage des notifications sur le téléphone, par appareil. Chaque action ne touche que les appareils de la personne
// connectée. Rien à revalider : aucune page n'affiche ces réglages, seule la fenêtre ouverte depuis la cloche.

const APPAREILS_MAX = 10;
const REFUS = { error: "Non autorisé." };
const COLONNES = "a_faire, reponses, equipe";

// Réglages de CET appareil pour CE compte ; null s'il n'est pas activé, ou s'il l'a été par quelqu'un d'autre.
export async function reglagesAppareil(endpoint: string): Promise<{ error?: string; reglages: ReglagesAppareil | null }> {
  const profile = await getCurrentProfile();
  if (!profile || typeof endpoint !== "string") return { ...REFUS, reglages: null };
  const { data, error } = await createAdminClient()
    .from("equipe_appareils").select(COLONNES).eq("endpoint", endpoint).eq("profile_id", profile.id).maybeSingle<ReglagesAppareil>();
  return error ? { error: "Réglages impossibles à lire, réessaie.", reglages: null } : { reglages: data };
}

export async function activerAppareil(abonnement: { endpoint: string; p256dh: string; auth: string }): Promise<{ error?: string; reglages?: ReglagesAppareil }> {
  const profile = await getCurrentProfile();
  if (!profile) return REFUS;
  const { endpoint, p256dh, auth } = abonnement ?? {};
  if (!endpointAutorise(endpoint) || typeof p256dh !== "string" || typeof auth !== "string" || !p256dh || !auth || p256dh.length > 200 || auth.length > 100) {
    return { error: "Ce navigateur n'est pas reconnu pour les notifications." };
  }
  const supabase = createAdminClient();
  const { data: miens, error: lecture } = await supabase.from("equipe_appareils").select("id, endpoint").eq("profile_id", profile.id).order("created_at");
  if (lecture) return { error: "Activation non enregistrée, réessaie." };
  // Un téléphone réinstallé change d'adresse : au-delà de la limite, le plus ancien laisse sa place.
  const autres = (miens ?? []).filter((a) => a.endpoint !== endpoint);
  if (autres.length >= APPAREILS_MAX) {
    await supabase.from("equipe_appareils").delete().in("id", autres.slice(0, autres.length - APPAREILS_MAX + 1).map((a) => a.id));
  }
  // Un même navigateur ne sert qu'à un compte à la fois : la dernière personne qui l'active le reprend, avec des
  // réglages neufs et rien de ce qui est arrivé avant.
  const { error: retrait } = await supabase.from("equipe_appareils").delete().eq("endpoint", endpoint);
  if (retrait) return { error: "Activation non enregistrée, réessaie." };
  // Réponses des profils coupées au départ (Loïc, 31/12/2026 : seulement le lien réal et ce qui est à faire) : un soir de
  // convocations il en arrive des dizaines. Qui les veut les active dans la fenêtre.
  const { data, error } = await supabase
    .from("equipe_appareils").insert({ profile_id: profile.id, endpoint, p256dh, auth, reponses: false }).select(COLONNES).single<ReglagesAppareil>();
  return error ? { error: "Activation non enregistrée, réessaie." } : { reglages: data };
}

export async function reglerAppareil(endpoint: string, sorte: SorteNotif, voulu: boolean): Promise<{ error?: string }> {
  const profile = await getCurrentProfile();
  if (!profile) return REFUS;
  if (typeof endpoint !== "string" || !SORTES.includes(sorte) || typeof voulu !== "boolean") return { error: "Réglage inconnu." };
  const { data, error } = await createAdminClient()
    .from("equipe_appareils")
    // Remise en route : on repart de maintenant, sans envoyer ce qui est arrivé pendant qu'elle était coupée.
    .update({ [sorte]: voulu, ...(voulu ? { [`${sorte}_jusqua`]: new Date().toISOString() } : {}) })
    .eq("endpoint", endpoint).eq("profile_id", profile.id).select("id");
  return error || !data || data.length === 0 ? { error: "Réglage non enregistré, réessaie." } : {};
}

export async function desactiverAppareil(endpoint: string): Promise<{ error?: string }> {
  const profile = await getCurrentProfile();
  if (!profile || typeof endpoint !== "string") return REFUS;
  const { error } = await createAdminClient().from("equipe_appareils").delete().eq("endpoint", endpoint).eq("profile_id", profile.id);
  return error ? { error: "Désactivation non enregistrée, réessaie." } : {};
}

const ESSAI: Envoi = { title: "📱 Ça marche !", body: "Les notifications de l'équipe arriveront ici.", url: "/notifs" };

// « Envoyer un essai » : une vraie notification, tout de suite, sur cet appareil seulement (même la nuit : on vient de
// la demander). Site d'essai : rien ne part, le navigateur l'affiche lui-même pour montrer à quoi elle ressemble.
export async function essayerAppareil(endpoint: string): Promise<{ error?: string; local?: Envoi }> {
  const profile = await getCurrentProfile();
  if (!profile || typeof endpoint !== "string") return REFUS;
  const supabase = createAdminClient();
  const { data: appareil } = await supabase
    .from("equipe_appareils").select("id, endpoint, p256dh, auth").eq("endpoint", endpoint).eq("profile_id", profile.id)
    .maybeSingle<{ id: string; endpoint: string; p256dh: string; auth: string }>();
  if (!appareil) return { error: "Cet appareil n'est plus activé : active-le de nouveau." };
  if (communicationsDesactivees()) return { local: ESSAI };
  if (!pushConfigure()) return { error: "Les notifications ne sont pas encore réglées sur le serveur." };
  const resultat = await envoyerSurAppareil(appareil, ESSAI);
  if (resultat === "envoye") return {};
  if (resultat === "perdu") {
    await supabase.from("equipe_appareils").delete().eq("id", appareil.id);
    return { error: "Cet appareil n'est plus abonné : active-le de nouveau." };
  }
  return { error: "L'essai n'est pas parti, réessaie dans un instant." };
}
