"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkVisibleFigurants } from "@/lib/figurants/access";
import { checkProjetAccess, getCurrentProfile } from "@/lib/auth/session";
import type { BookingStatut } from "@/lib/bookings/types";
import { heuresDesCreneaux, lirePause } from "@/lib/casting-presentiel/pause";

function str(fd: FormData, key: string): string | null {
  const v = fd.get(key);
  if (typeof v !== "string" || v.trim() === "") return null;
  return v.trim();
}

async function checkEntryAccess(entryId: string): Promise<string | null> {
  const supabase = createAdminClient();
  const { data } = await supabase.from("casting_presentiel_entries").select("projet_id").eq("id", entryId).maybeSingle();
  if (!data) return "Élément introuvable.";
  return checkProjetAccess(data.projet_id);
}

async function checkJourneeAccess(journeeId: string): Promise<string | null> {
  const supabase = createAdminClient();
  const { data } = await supabase
    .from("casting_presentiel_journees")
    .select("projet_id")
    .eq("id", journeeId)
    .maybeSingle();
  if (!data) return "Élément introuvable.";
  return checkProjetAccess(data.projet_id);
}

export async function createPresentielJournee(projetId: string, _previous: { error: string }, formData: FormData): Promise<{ error: string }> {
  const accessError = await checkProjetAccess(projetId);
  if (accessError) return { error: accessError };

  const dates = Array.from(new Set(formData.getAll("date").map((d) => String(d).trim()).filter(Boolean)));
  if (dates.length === 0) return { error: "Choisis au moins une date." };

  const supabase = createAdminClient();
  const { error } = await supabase
    .from("casting_presentiel_journees")
    .upsert(
      dates.map((date) => ({ projet_id: projetId, date })),
      { onConflict: "projet_id,date" }
    );
  if (error) return { error: "Impossible de créer les journées de casting." };

  revalidatePath("/casting/presentiel");
  if (dates.length === 1) {
    redirect(`/casting/presentiel/journee?projet_id=${projetId}&date=${dates[0]}`);
  }
  redirect("/casting/presentiel");
}

export async function deletePresentielJournee(journeeId: string) {
  const supabase = createAdminClient();
  const { data: journee, error: journeeError } = await supabase
    .from("casting_presentiel_journees")
    .select("projet_id")
    .eq("id", journeeId)
    .maybeSingle();
  if (journeeError) return { error: "Impossible de vérifier cette journée." };
  if (!journee) return { error: "Journée introuvable." };
  const accessError = await checkProjetAccess(journee.projet_id);
  if (accessError) return { error: accessError };

  const { count, error: countError } = await supabase
    .from("casting_presentiel_entries")
    .select("id", { count: "exact", head: true })
    .eq("journee_id", journeeId);
  if (countError || count === null) return { error: "Impossible de vérifier les profils de la journée." };
  if (count > 0) return { error: "Cette journée contient encore des profils." };

  const { error } = await supabase.from("casting_presentiel_journees").delete().eq("id", journeeId);
  if (error) return { error: "Impossible de supprimer cette journée." };
  revalidatePath("/casting/presentiel");
  revalidatePath("/casting");
  return { ok: true };
}

export async function updatePresentielLieu(journeeId: string, lieu: string | null) {
  const accessError = await checkJourneeAccess(journeeId);
  if (accessError) return { error: accessError };

  const supabase = createAdminClient();
  const { error } = await supabase.from("casting_presentiel_journees").update({ lieu }).eq("id", journeeId);
  if (error) return { error: error.message };

  revalidatePath("/casting/presentiel/journee");
  revalidatePath("/casting");
  return { success: true as const };
}

export async function addFigurantToPresentielJournee(
  journeeId: string,
  figurantId: string,
  projetId: string,
  roleId: string | null
): Promise<{ error?: string; success?: true }> {
  const accessError = await checkProjetAccess(projetId);
  if (accessError) return { error: accessError };

  const personError = await checkVisibleFigurants([figurantId]);
  if (personError) return { error: personError };

  const supabase = createAdminClient();

  const { data: existing } = await supabase
    .from("casting_presentiel_entries")
    .select("id")
    .eq("journee_id", journeeId)
    .eq("figurant_id", figurantId)
    .maybeSingle();
  if (existing) return { error: "Ce profil est déjà sur cette journée." };

  const { error } = await supabase.from("casting_presentiel_entries").insert({
    figurant_id: figurantId,
    projet_id: projetId,
    journee_id: journeeId,
    role_id: roleId,
    statut: "proposé",
    ajoute_par: (await getCurrentProfile())?.id ?? null,
  });
  if (error) return { error: error.message };

  revalidatePath("/casting/presentiel/journee");
  revalidatePath("/casting");
  return { success: true };
}

export async function updatePresentielEntryRole(entryId: string, roleId: string | null) {
  const accessError = await checkEntryAccess(entryId);
  if (accessError) return { error: accessError };

  const supabase = createAdminClient();
  const { error } = await supabase.from("casting_presentiel_entries").update({ role_id: roleId }).eq("id", entryId);
  if (error) return { error: "Impossible de modifier le rôle." };
  revalidatePath("/casting/presentiel/journee");
  revalidatePath("/casting");
  return { success: true as const };
}

export async function updatePresentielEntryNotes(entryId: string, notes: string) {
  const accessError = await checkEntryAccess(entryId);
  if (accessError) return { error: accessError };

  const supabase = createAdminClient();
  const { error } = await supabase.from("casting_presentiel_entries").update({ notes: notes.trim() || null }).eq("id", entryId);
  if (error) return { error: "Impossible d’enregistrer les notes." };
  revalidatePath("/casting/presentiel/journee");
  revalidatePath("/casting");
  return { success: true as const };
}

// Envoi rapide depuis le panneau d'un rôle (page /casting) : ajoute une
// sélection de profils directement à une journée de casting présentiel, et
// les place dans un créneau si un a été choisi — en un seul aller-retour,
// pas de recherche nom par nom depuis la page de la journée.
export async function sendFigurantsToPresentiel(
  figurantIds: string[],
  projetId: string,
  journeeId: string,
  creneauId: string | null,
  roleId: string | null
): Promise<{ error?: string; ok?: number; deja?: number }> {
  if (figurantIds.length === 0) return { error: "Aucun profil sélectionné." };
  const accessError = await checkProjetAccess(projetId);
  if (accessError) return { error: accessError };

  const personError = await checkVisibleFigurants(figurantIds);
  if (personError) return { error: personError };

  const supabase = createAdminClient();
  const auteur = await getCurrentProfile();
  let ok = 0;
  let deja = 0;
  for (const figurantId of figurantIds) {
    const { data: existing } = await supabase
      .from("casting_presentiel_entries")
      .select("id")
      .eq("journee_id", journeeId)
      .eq("figurant_id", figurantId)
      .maybeSingle();
    if (existing) {
      deja += 1;
      continue;
    }
    const { error } = await supabase.from("casting_presentiel_entries").insert({
      figurant_id: figurantId,
      projet_id: projetId,
      journee_id: journeeId,
      role_id: roleId,
      creneau_id: creneauId,
      statut: "proposé",
      ajoute_par: auteur?.id ?? null,
    });
    if (!error) ok += 1;
  }

  revalidatePath("/casting/presentiel/journee");
  revalidatePath("/casting");
  revalidatePath("/casting/presentiel");
  return { ok, deja };
}

export async function removePresentielEntry(entryId: string) {
  const accessError = await checkEntryAccess(entryId);
  if (accessError) return { error: accessError };

  const supabase = createAdminClient();
  const { error } = await supabase.from("casting_presentiel_entries").delete().eq("id", entryId);
  if (error) return { error: "Impossible de retirer ce profil." };
  revalidatePath("/casting/presentiel/journee");
  revalidatePath("/casting");
  return {};
}

export async function updatePresentielStatut(entryId: string, statut: BookingStatut) {
  const accessError = await checkEntryAccess(entryId);
  if (accessError) return { error: accessError };

  const supabase = createAdminClient();
  const { error } = await supabase.from("casting_presentiel_entries").update({ statut }).eq("id", entryId);
  if (error) return { error: "Impossible de modifier le statut." };
  revalidatePath("/casting/presentiel/journee");
  revalidatePath("/casting");
  return {};
}

// Changement de statut groupé — depuis une sélection multiple sur la
// journée, plutôt que profil par profil.
export async function updatePresentielStatutBulk(
  entryIds: string[],
  statut: BookingStatut
): Promise<{ error?: string; ok?: number }> {
  if (!Array.isArray(entryIds) || entryIds.length === 0 || entryIds.length > 500 || new Set(entryIds).size !== entryIds.length) return { error: "Sélection invalide." };

  const supabase = createAdminClient();
  const { data: entries, error: lookupError } = await supabase.from("casting_presentiel_entries").select("id, projet_id").in("id", entryIds);
  if (lookupError || !entries || entries.length !== entryIds.length || entries.some((e) => !entryIds.includes(e.id))) return { error: "Impossible de vérifier tous les profils sélectionnés." };
  const projetIds = Array.from(new Set((entries ?? []).map((e) => e.projet_id)));
  for (const projetId of projetIds) {
    const accessError = await checkProjetAccess(projetId);
    if (accessError) return { error: accessError };
  }

  const { error } = await supabase.from("casting_presentiel_entries").update({ statut }).in("id", entryIds);
  if (error) return { error: error.message };

  revalidatePath("/casting/presentiel/journee");
  revalidatePath("/casting");
  return { ok: entryIds.length };
}

export async function addPresentielCreneau(journeeId: string, _prevState: unknown, formData: FormData) {
  const accessError = await checkJourneeAccess(journeeId);
  if (accessError) return { error: accessError };

  const heureDebut = str(formData, "heure_debut");
  const heureFin = str(formData, "heure_fin");
  const capacite = Number(str(formData, "capacite") ?? "1");

  if (!heureDebut || !heureFin) return { error: "Heure de début et de fin obligatoires." };
  if (!Number.isInteger(capacite) || capacite < 1 || capacite > 10000) return { error: "Capacité invalide." };
  const formatHeure = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (!formatHeure.test(heureDebut) || !formatHeure.test(heureFin) || heureFin <= heureDebut) return { error: "Le créneau doit finir après son début." };

  const supabase = createAdminClient();
  const { error } = await supabase.from("casting_presentiel_creneaux").insert({
    journee_id: journeeId,
    heure_debut: heureDebut,
    heure_fin: heureFin,
    capacite,
  });

  if (error) return { error: error.message };
  revalidatePath("/casting/presentiel/journee");
  revalidatePath("/casting");
  return { success: true };
}

export async function generatePresentielCreneaux(journeeId: string, _prevState: unknown, formData: FormData) {
  const accessError = await checkJourneeAccess(journeeId);
  if (accessError) return { error: accessError };

  const heureDebut = str(formData, "heure_debut");
  const heureFin = str(formData, "heure_fin");
  const dureeMinutes = Number(str(formData, "duree_minutes") ?? "60");
  const capacite = Number(str(formData, "capacite") ?? "3");

  if (!heureDebut || !heureFin) return { error: "Heure de début et de fin de journée obligatoires." };
  if (!Number.isInteger(dureeMinutes) || dureeMinutes < 5 || dureeMinutes > 1440) return { error: "Durée par créneau invalide." };
  if (!Number.isInteger(capacite) || capacite < 1 || capacite > 10000) return { error: "Capacité invalide." };

  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(heureDebut) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(heureFin)) return { error: "Heure invalide." };
  const lu = lirePause(formData);
  if ("error" in lu) return { error: lu.error };
  const pause = lu.pause;

  const [startH, startM] = heureDebut.split(":").map(Number);
  const [endH, endM] = heureFin.split(":").map(Number);
  const startTotal = startH * 60 + startM;
  const endTotal = endH * 60 + endM;

  if (!Number.isFinite(startTotal) || !Number.isFinite(endTotal) || endTotal <= startTotal) {
    return { error: "L'heure de fin doit être après l'heure de début." };
  }

  const supabase = createAdminClient();
  const { data: existing, error: existingError } = await supabase
    .from("casting_presentiel_creneaux")
    .select("heure_debut")
    .eq("journee_id", journeeId);
  if (existingError || !existing) return { error: "Impossible de vérifier les créneaux existants." };
  const existingSet = new Set((existing ?? []).map((c) => c.heure_debut.slice(0, 5)));

  function toHHMM(totalMinutes: number) {
    return `${String(Math.floor(totalMinutes / 60)).padStart(2, "0")}:${String(totalMinutes % 60).padStart(2, "0")}`;
  }

  const toInsert: { journee_id: string; heure_debut: string; heure_fin: string; capacite: number }[] = [];
  for (const t of heuresDesCreneaux(startTotal, endTotal, dureeMinutes, pause)) {
    const debut = toHHMM(t);
    if (existingSet.has(debut)) continue;
    toInsert.push({
      journee_id: journeeId,
      heure_debut: debut,
      heure_fin: toHHMM(t + dureeMinutes),
      capacite,
    });
  }

  // La pause déjeuner est enregistrée sur la journée (elle s'affiche dans les créneaux et sur le planning).
  const { error: pauseError } = await supabase
    .from("casting_presentiel_journees")
    .update({ pause_debut: pause?.debut ?? null, pause_fin: pause?.fin ?? null })
    .eq("id", journeeId);
  if (pauseError) return { error: "Impossible d'enregistrer la pause déjeuner." };

  if (toInsert.length === 0) {
    revalidatePath("/casting/presentiel/journee");
    revalidatePath("/casting");
    return { error: "Aucun nouveau créneau à créer (déjà existants ou plage horaire vide)." };
  }

  const { error } = await supabase.from("casting_presentiel_creneaux").insert(toInsert);
  if (error) return { error: error.message };

  revalidatePath("/casting/presentiel/journee");
  revalidatePath("/casting");
  return { success: true, count: toInsert.length };
}

// Régler ou retirer la pause déjeuner d'une journée, sans toucher aux créneaux.
export async function enregistrerPausePresentiel(
  journeeId: string,
  _prevState: unknown,
  formData: FormData,
): Promise<{ error?: string; success?: boolean }> {
  const accessError = await checkJourneeAccess(journeeId);
  if (accessError) return { error: accessError };
  const lu = lirePause(formData);
  if ("error" in lu) return { error: lu.error };
  const supabase = createAdminClient();
  const { error } = await supabase
    .from("casting_presentiel_journees")
    .update({ pause_debut: lu.pause?.debut ?? null, pause_fin: lu.pause?.fin ?? null })
    .eq("id", journeeId);
  if (error) return { error: "Impossible d'enregistrer la pause déjeuner." };
  revalidatePath("/casting/presentiel/journee");
  revalidatePath("/casting");
  return { success: true };
}

export async function removePresentielCreneau(creneauId: string): Promise<{ error?: string }> {
  const supabase = createAdminClient();
  const { data: creneau, error: lookupError } = await supabase
    .from("casting_presentiel_creneaux").select("journee_id").eq("id", creneauId).maybeSingle();
  if (lookupError || !creneau) return { error: "Impossible de vérifier ce créneau." };
  const accessError = await checkJourneeAccess(creneau.journee_id);
  if (accessError) return { error: accessError };
  const { error: updateError } = await supabase.from("casting_presentiel_entries").update({ creneau_id: null }).eq("creneau_id", creneauId);
  if (updateError) return { error: "Impossible de retirer les profils du créneau." };
  const { error: deleteError } = await supabase.from("casting_presentiel_creneaux").delete().eq("id", creneauId);
  if (deleteError) {
    revalidatePath("/casting/presentiel/journee");
  revalidatePath("/casting");
    return { error: "Les profils ont été retirés du créneau, mais sa suppression a échoué. Vérifie le planning." };
  }
  revalidatePath("/casting/presentiel/journee");
  revalidatePath("/casting");
  return {};
}

export async function assignPresentielEntryToCreneau(entryId: string, creneauId: string | null) {
  const accessError = await checkEntryAccess(entryId);
  if (accessError) return { error: accessError };

  const supabase = createAdminClient();
  if (creneauId) {
    const [current, target] = await Promise.all([
      supabase.from("casting_presentiel_entries").select("journee_id").eq("id", entryId).maybeSingle(),
      supabase.from("casting_presentiel_creneaux").select("journee_id").eq("id", creneauId).maybeSingle(),
    ]);
    if (current.error || target.error || !current.data || !target.data || current.data.journee_id !== target.data.journee_id) return { error: "Le créneau doit appartenir à cette journée." };
  }
  const { error } = await supabase.from("casting_presentiel_entries").update({ creneau_id: creneauId }).eq("id", entryId);
  if (error) return { error: "Affectation du créneau impossible." };
  revalidatePath("/casting/presentiel/journee");
  revalidatePath("/casting");
}

// Suivi comme dans Bookings (08/12/2026) : la convocation envoyée reste affichée sur la carte.
export async function noterConvocationPresentiel(entryId: string): Promise<{ error?: string }> {
  const accessError = await checkEntryAccess(entryId);
  if (accessError) return { error: accessError };
  const supabase = createAdminClient();
  const { error } = await supabase
    .from("casting_presentiel_entries")
    .update({ convocation_envoyee_le: new Date().toISOString() })
    .eq("id", entryId);
  if (error) return { error: "Convocation envoyée, mais pas notée sur la carte." };
  revalidatePath("/casting/presentiel/journee");
  revalidatePath("/casting");
  return {};
}

// « Convoqué·e » coché ou décoché à la main (10/12/2026) : convocation partie par texto, par téléphone, par l'agent ou
// par un autre message que le bouton « 📨 Convocation ».
export async function marquerConvocationPresentiel(entryId: string, convoque: boolean): Promise<{ error?: string }> {
  const accessError = await checkEntryAccess(entryId);
  if (accessError) return { error: accessError };
  const supabase = createAdminClient();
  const { error } = await supabase
    .from("casting_presentiel_entries")
    .update({ convocation_envoyee_le: convoque ? new Date().toISOString() : null })
    .eq("id", entryId);
  if (error) return { error: "Convocation non enregistrée, réessaie." };
  revalidatePath("/casting/presentiel/journee");
  revalidatePath("/casting");
  return {};
}

// « Répondu » coché ou décoché à la main (réponse par mail, par téléphone, de l'agent…).
export async function marquerReponsePresentiel(entryId: string, recu: boolean): Promise<{ error?: string }> {
  const accessError = await checkEntryAccess(entryId);
  if (accessError) return { error: accessError };
  const supabase = createAdminClient();
  const { error } = await supabase
    .from("casting_presentiel_entries")
    .update({ reponse_recue_le: recu ? new Date().toISOString() : null })
    .eq("id", entryId);
  if (error) return { error: "Réponse non enregistrée, réessaie." };
  revalidatePath("/casting/presentiel/journee");
  revalidatePath("/casting");
  return {};
}

// Depuis la carte d'un profil dans le Casting (09/12/2026) : le placer sur un jour et un créneau de présentiel,
// le changer de créneau ou de jour, sans ouvrir la page de la journée. Un profil a une seule place par rôle :
// s'il est déjà placé pour ce rôle, on le déplace. Changer de jour ou d'heure remet sa convocation à envoyer.
export async function placerEnPresentiel(params: {
  projetId: string;
  roleId: string;
  figurantId: string;
  journeeId: string;
  creneauId: string | null;
}): Promise<{ error?: string }> {
  const { projetId, roleId, figurantId, journeeId, creneauId } = params;
  const accessError = await checkProjetAccess(projetId);
  if (accessError) return { error: accessError };
  const personError = await checkVisibleFigurants([figurantId]);
  if (personError) return { error: personError };

  const supabase = createAdminClient();
  const { data: journee } = await supabase
    .from("casting_presentiel_journees")
    .select("id, projet_id")
    .eq("id", journeeId)
    .maybeSingle();
  if (!journee || journee.projet_id !== projetId) return { error: "Journée introuvable." };
  if (creneauId) {
    const { data: creneau } = await supabase.from("casting_presentiel_creneaux").select("journee_id").eq("id", creneauId).maybeSingle();
    if (!creneau || creneau.journee_id !== journeeId) return { error: "Ce créneau n'est pas sur cette journée." };
  }

  const [{ data: pourCeRole }, { data: surCeJour }] = await Promise.all([
    supabase
      .from("casting_presentiel_entries")
      .select("id, journee_id, creneau_id")
      .eq("projet_id", projetId)
      .eq("role_id", roleId)
      .eq("figurant_id", figurantId)
      .maybeSingle(),
    supabase
      .from("casting_presentiel_entries")
      .select("id, role_id")
      .eq("journee_id", journeeId)
      .eq("figurant_id", figurantId)
      .maybeSingle(),
  ]);
  if (surCeJour && surCeJour.id !== pourCeRole?.id) {
    return { error: "Ce profil est déjà convoqué ce jour-là pour un autre rôle : change plutôt son créneau depuis ce rôle-là." };
  }

  if (pourCeRole) {
    const change = pourCeRole.journee_id !== journeeId || pourCeRole.creneau_id !== creneauId;
    if (!change) return {};
    const { error } = await supabase
      .from("casting_presentiel_entries")
      .update({ journee_id: journeeId, creneau_id: creneauId, convocation_envoyee_le: null, reponse_recue_le: null })
      .eq("id", pourCeRole.id);
    if (error) return { error: "Impossible de changer le créneau." };
  } else {
    const { error } = await supabase.from("casting_presentiel_entries").insert({
      figurant_id: figurantId,
      projet_id: projetId,
      journee_id: journeeId,
      role_id: roleId,
      creneau_id: creneauId,
      statut: "proposé",
      ajoute_par: (await getCurrentProfile())?.id ?? null,
    });
    if (error) return { error: "Impossible de placer ce profil." };
  }
  revalidatePath("/casting");
  revalidatePath("/casting/presentiel");
  revalidatePath("/casting/presentiel/journee");
  revalidatePath("/casting");
  return {};
}

export async function retirerDuPresentiel(params: { projetId: string; roleId: string; figurantId: string }): Promise<{ error?: string }> {
  const accessError = await checkProjetAccess(params.projetId);
  if (accessError) return { error: accessError };
  const supabase = createAdminClient();
  const { error } = await supabase
    .from("casting_presentiel_entries")
    .delete()
    .eq("projet_id", params.projetId)
    .eq("role_id", params.roleId)
    .eq("figurant_id", params.figurantId);
  if (error) return { error: "Impossible de retirer ce profil du présentiel." };
  revalidatePath("/casting");
  revalidatePath("/casting/presentiel");
  revalidatePath("/casting/presentiel/journee");
  revalidatePath("/casting");
  return {};
}

// Plusieurs profils d'un rôle d'un coup (barre de sélection du Casting, 09/12/2026) : tous sur le créneau choisi
// (ou sur la journée, heure à fixer). Pas de répartition automatique : c'est la cheffe qui choisit. Les profils
// passent en mode présentiel.
export async function placerPlusieursEnPresentiel(params: {
  projetId: string;
  roleId: string;
  figurantIds: string[];
  journeeId: string;
  creneauId: string | null;
}): Promise<{ error?: string; places?: number; sansHeure?: number; erreurs?: string[] }> {
  const { projetId, roleId, figurantIds, journeeId, creneauId } = params;
  if (figurantIds.length === 0) return { error: "Aucun profil sélectionné." };
  const accessError = await checkProjetAccess(projetId);
  if (accessError) return { error: accessError };
  const personError = await checkVisibleFigurants(figurantIds);
  if (personError) return { error: personError };

  const supabase = createAdminClient();
  let places = 0;
  let sansHeure = 0;
  const erreurs: string[] = [];
  for (const figurantId of figurantIds) {
    const r = await placerEnPresentiel({ projetId, roleId, figurantId, journeeId, creneauId });
    if (r.error) {
      erreurs.push(r.error);
      continue;
    }
    if (creneauId) places += 1;
    else sansHeure += 1;
  }
  await supabase
    .from("casting_entries")
    .update({ mode: "presentiel" })
    .eq("projet_id", projetId)
    .eq("role_id", roleId)
    .in("figurant_id", figurantIds);
  revalidatePath("/casting");
  return { places, sansHeure, erreurs: [...new Set(erreurs)] };
}

// Création des journées depuis le panneau « 📅 Présentiel » du Casting (09/12/2026) : on reste sur le Casting.
export async function creerJourneesPresentielSurPlace(projetId: string, _previous: { error: string }, formData: FormData): Promise<{ error: string }> {
  const accessError = await checkProjetAccess(projetId);
  if (accessError) return { error: accessError };
  const dates = Array.from(new Set(formData.getAll("date").map((d) => String(d).trim()).filter(Boolean)));
  if (dates.length === 0) return { error: "Choisis au moins une date." };
  const supabase = createAdminClient();
  const { error } = await supabase
    .from("casting_presentiel_journees")
    .upsert(
      dates.map((date) => ({ projet_id: projetId, date })),
      { onConflict: "projet_id,date" }
    );
  if (error) return { error: "Impossible de créer les journées de casting." };
  revalidatePath("/casting/presentiel");
  revalidatePath("/casting");
  return { error: "" };
}
