"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkVisibleFigurants } from "@/lib/figurants/access";
import { validateImageUpload } from "@/lib/media/validate-upload";
import { recordFigurantMessage } from "@/lib/candidats/messaging";
import { checkProjetAccess } from "@/lib/auth/session";
import type { EssayageStatut } from "./types";

// Deux petits helpers pour les fonctions qui ne reçoivent qu'un id
// d'essayage/journée d'essayage plutôt que le projet directement.
async function checkEssayageAccess(essayageId: string): Promise<string | null> {
  const supabase = createAdminClient();
  const { data } = await supabase.from("essayages").select("projet_id").eq("id", essayageId).maybeSingle();
  if (!data) return "Élément introuvable.";
  return checkProjetAccess(data.projet_id);
}

async function checkEssayageJourneeAccess(essayageJourneeId: string): Promise<string | null> {
  const supabase = createAdminClient();
  const { data } = await supabase
    .from("essayage_journees")
    .select("projet_id")
    .eq("id", essayageJourneeId)
    .maybeSingle();
  if (!data) return "Élément introuvable.";
  return checkProjetAccess(data.projet_id);
}

// Un essayage sans lieu suit le lieu calibré du projet ; un lieu n'est enregistré sur la personne que s'il est
// différent (exception pour elle seule). Ainsi, recalibrer le lieu du projet vaut pour tout le monde.
async function lieuPropre(
  supabase: ReturnType<typeof createAdminClient>,
  projetId: string,
  lieu: string | null,
  adresse: string | null
): Promise<{ lieu: string | null; adresse: string | null }> {
  const nom = lieu?.trim() || null;
  const rue = adresse?.trim() || null;
  if (!nom && !rue) return { lieu: null, adresse: null };
  const { data } = await supabase.from("essayage_lieux").select("nom, adresse").eq("projet_id", projetId).maybeSingle();
  const pareil = (a: string | null, b: string | null | undefined) => (a ?? "").toLowerCase() === (b ?? "").trim().toLowerCase();
  if (data && pareil(nom, data.nom) && (!rue || pareil(rue, data.adresse))) return { lieu: null, adresse: null };
  return { lieu: nom, adresse: rue };
}

// Rattache un essayage daté à la journée d'essayage du projet (créée au besoin) : sans cela il n'apparaît dans
// aucune journée de la page Essayages.
async function journeePour(
  supabase: ReturnType<typeof createAdminClient>,
  projetId: string,
  date: string | null
): Promise<{ id: string | null; error?: string }> {
  if (!date) return { id: null };
  const { data: existante } = await supabase.from("essayage_journees").select("id").eq("projet_id", projetId).eq("date", date).maybeSingle();
  if (existante) return { id: existante.id };
  const { data, error } = await supabase
    .from("essayage_journees")
    .upsert({ projet_id: projetId, date }, { onConflict: "projet_id,date" })
    .select("id")
    .single();
  if (error || !data) return { id: null, error: "Impossible de créer la journée d'essayage." };
  return { id: data.id };
}

// Photo "en tenue" prise pendant l'essayage — rattachée à ce projet
// précisément, elle remplacera le portrait générique sur les trombis et
// fiches mensu de ce projet (voir pickPortrait/pickFichePhotos).
export async function uploadTenuePhoto(figurantId: string, projetId: string, formData: FormData) {
  const accessError = await checkProjetAccess(projetId);
  if (accessError) return { error: accessError };

  const file = formData.get("photo");
  if (!(file instanceof File) || file.size === 0) return { error: "Aucune photo sélectionnée." };

  const personError = await checkVisibleFigurants([figurantId]);
  if (personError) return { error: personError };

  const supabase = createAdminClient();
  const validated = await validateImageUpload(file);
  if (validated.error) return { error: validated.error };
  const ext = validated.extension;
  const path = `${figurantId}/tenue-${crypto.randomUUID()}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from("figurant-photos")
    .upload(path, file, { contentType: validated.mimeType, upsert: false });
  if (uploadError) return { error: uploadError.message };

  const { error: insertError } = await supabase
    .from("figurant_photos")
    .insert({ figurant_id: figurantId, type: "tenue", storage_path: path, projet_id: projetId });
  if (insertError) {
    await supabase.storage.from("figurant-photos").remove([path]);
    return { error: insertError.message };
  }

  revalidatePath("/essayages/journee");
  revalidatePath("/bookings/documents");
  return { success: true as const };
}

export async function recordEssayageMessage(
  figurantId: string,
  corps: string,
  email?: string | null,
  subject?: string,
  projetId?: string | null
) {
  return recordFigurantMessage({ figurantId, corps, categorie: "essayage", email, subject, projetId });
}

function str(fd: FormData, key: string): string | null {
  const v = fd.get(key);
  if (typeof v !== "string" || v.trim() === "") return null;
  return v.trim();
}

function buildEssayagePayload(fd: FormData) {
  return {
    figurant_id: str(fd, "figurant_id") ?? "",
    projet_id: str(fd, "projet_id") ?? "",
    date: str(fd, "date"),
    heure: str(fd, "heure"),
    lieu: str(fd, "lieu"),
    statut: (str(fd, "statut") ?? "proposé") as EssayageStatut,
    notes: str(fd, "notes"),
  };
}

export async function createEssayage(_prevState: unknown, formData: FormData) {
  const payload = buildEssayagePayload(formData);
  if (!payload.figurant_id || !payload.projet_id) {
    return { error: "Figurant et projet sont obligatoires." };
  }
  const accessError = await checkProjetAccess(payload.projet_id);
  if (accessError) return { error: accessError };

  const personError = await checkVisibleFigurants([payload.figurant_id]);
  if (personError) return { error: personError };

  const supabase = createAdminClient();
  if (payload.date) {
    const { data: doublon } = await supabase
      .from("essayages")
      .select("id")
      .eq("figurant_id", payload.figurant_id)
      .eq("projet_id", payload.projet_id)
      .eq("date", payload.date)
      .limit(1);
    if (doublon?.length) return { error: "Ce profil a déjà un essayage ce jour-là sur ce projet." };
  }
  const journee = await journeePour(supabase, payload.projet_id, payload.date);
  if (journee.error) return { error: journee.error };
  const lieu = await lieuPropre(supabase, payload.projet_id, payload.lieu, null);
  const { data, error } = await supabase
    .from("essayages")
    .insert({ ...payload, lieu: lieu.lieu, essayage_journee_id: journee.id })
    .select("id")
    .single();

  if (error) {
    return { error: "Impossible de créer cet essayage." };
  }
  if (payload.statut === "fait") await supabase.rpc("attribuer_numero_costume", { p_essayage_id: data.id });

  revalidatePath("/essayages");
  revalidatePath("/essayages/journee");
  redirect(`/essayages/${data.id}`);
}

export async function updateEssayage(id: string, _prevState: unknown, formData: FormData) {
  const payload = buildEssayagePayload(formData);
  if (!payload.figurant_id || !payload.projet_id) {
    return { error: "Figurant et projet sont obligatoires." };
  }
  const accessError = await checkProjetAccess(payload.projet_id);
  if (accessError) return { error: accessError };

  const personError = await checkVisibleFigurants([payload.figurant_id]);
  if (personError) return { error: personError };

  const supabase = createAdminClient();
  const { data: existing, error: lookupError } = await supabase
    .from("essayages")
    .select("projet_id, essayage_journee_id, figurant_id, numero_costume")
    .eq("id", id)
    .maybeSingle();
  if (lookupError || !existing) return { error: "Impossible de vérifier cet essayage." };
  const existingAccessError = await checkProjetAccess(existing.projet_id);
  if (existingAccessError) return { error: existingAccessError };
  if (payload.date) {
    const { data: doublon } = await supabase
      .from("essayages")
      .select("id")
      .eq("figurant_id", payload.figurant_id)
      .eq("projet_id", payload.projet_id)
      .eq("date", payload.date)
      .neq("id", id)
      .limit(1);
    if (doublon?.length) return { error: "Ce profil a déjà un essayage ce jour-là sur ce projet." };
  }
  const journee = await journeePour(supabase, payload.projet_id, payload.date);
  if (journee.error) return { error: journee.error };
  const lieu = await lieuPropre(supabase, payload.projet_id, payload.lieu, null);
  // Changement de journée, de projet ou de personne : le créneau (propre à l'ancienne journée) et le numéro de
  // costume (propre à la personne sur le projet) ne valent plus.
  const journeeChange = journee.id !== existing.essayage_journee_id;
  const personneChange = payload.figurant_id !== existing.figurant_id || payload.projet_id !== existing.projet_id;
  const { error } = await supabase
    .from("essayages")
    .update({
      ...payload,
      lieu: lieu.lieu,
      essayage_journee_id: journee.id,
      ...(journeeChange ? { creneau_id: null } : {}),
      ...(personneChange ? { numero_costume: null } : {}),
    })
    .eq("id", id);

  if (error) {
    return { error: "Impossible d'enregistrer cet essayage." };
  }
  if (payload.statut === "fait") await supabase.rpc("attribuer_numero_costume", { p_essayage_id: id });

  revalidatePath("/essayages");
  revalidatePath("/essayages/journee");
  revalidatePath(`/essayages/${id}`);
  redirect(`/essayages/${id}`);
}

export async function deleteEssayage(id: string) {
  const supabase = createAdminClient();
  const { data: existing, error: lookupError } = await supabase.from("essayages").select("projet_id").eq("id", id).maybeSingle();
  if (lookupError || !existing) throw new Error("Impossible de vérifier cet essayage.");
  const accessError = await checkProjetAccess(existing.projet_id);
  if (accessError) throw new Error(accessError);
  const { error } = await supabase.from("essayages").delete().eq("id", id);
  if (error) throw new Error("Impossible de supprimer cet essayage.");
  revalidatePath("/essayages");
  redirect("/essayages");
}

// Accepte un ou plusieurs champs "date" (formData.getAll) pour créer
// plusieurs journées en une fois — plus besoin de repasser par le
// formulaire une date à la fois. Avec une seule date, on redirige
// directement dessus comme avant ; avec plusieurs, on reste sur la liste
// pour voir toutes les journées créées d'un coup.
export async function createEssayageJournee(projetId: string, _previous: { error: string }, formData: FormData): Promise<{ error: string }> {
  const accessError = await checkProjetAccess(projetId);
  if (accessError) return { error: accessError };

  const dates = Array.from(new Set(formData.getAll("date").map((d) => String(d).trim()).filter(Boolean)));
  if (dates.length === 0) return { error: "Choisis au moins une date." };

  const supabase = createAdminClient();
  const { error } = await supabase
    .from("essayage_journees")
    .upsert(
      dates.map((date) => ({ projet_id: projetId, date })),
      { onConflict: "projet_id,date" }
    );
  if (error) return { error: "Impossible de créer les journées d’essayage." };

  revalidatePath("/essayages");
  if (dates.length === 1) {
    redirect(`/essayages/journee?projet_id=${projetId}&date=${dates[0]}`);
  }
  redirect("/essayages");
}

// Recalibrer le lieu (nom + adresse) d'une journée déjà créée, sans
// toucher à sa date — utilisé depuis la première page des essayages.
// Le lieu d'essayage se calibre une fois pour tout le projet — réutilisé
// automatiquement sur toutes ses journées d'essayage (pas à reconfigurer
// date par date). Table dédiée au module essayages, pas de colonne sur
// projets.
export async function updateEssayageLieuProjet(projetId: string, nom: string | null, adresse: string | null) {
  const accessError = await checkProjetAccess(projetId);
  if (accessError) return { error: accessError };

  const supabase = createAdminClient();
  const { error } = await supabase
    .from("essayage_lieux")
    .upsert({ projet_id: projetId, nom, adresse, updated_at: new Date().toISOString() }, { onConflict: "projet_id" });
  if (error) return { error: error.message };

  revalidatePath("/essayages");
  revalidatePath("/essayages/journee");
  return { success: true as const };
}

// Change le lieu pour une personne précise, indépendamment du reste de la
// journée (ex. cette personne va essayer ailleurs pour X raison).
export async function updateEssayageLieu(id: string, lieu: string | null, adresse: string | null) {
  const accessError = await checkEssayageAccess(id);
  if (accessError) return { error: accessError };

  const supabase = createAdminClient();
  const { data: essayage } = await supabase.from("essayages").select("projet_id").eq("id", id).maybeSingle();
  if (!essayage) return { error: "Élément introuvable." };
  const propre = await lieuPropre(supabase, essayage.projet_id, lieu, adresse);
  const { error } = await supabase.from("essayages").update(propre).eq("id", id);
  if (error) return { error: "Impossible de modifier le lieu." };

  revalidatePath("/essayages/journee");
  return { success: true as const };
}

export async function addFigurantToEssayageJournee(
  essayageJourneeId: string,
  figurantId: string,
  projetId: string,
  date: string
) {
  const accessError = await checkProjetAccess(projetId);
  if (accessError) return { error: accessError };

  const personError = await checkVisibleFigurants([figurantId]);
  if (personError) return { error: personError };

  const supabase = createAdminClient();

  // Audit du 31/10/2026 : la journée d'essayage doit appartenir au projet vérifié ci-dessus (sinon un essayage
  // pouvait être rattaché à la journée d'une autre équipe).
  const { data: journee } = await supabase.from("essayage_journees").select("projet_id").eq("id", essayageJourneeId).maybeSingle();
  if (!journee || journee.projet_id !== projetId) return { error: "Journée d'essayage introuvable." };

  const { data: existing } = await supabase
    .from("essayages")
    .select("id")
    .eq("figurant_id", figurantId)
    .eq("projet_id", projetId)
    .eq("date", date)
    .maybeSingle();

  if (existing) return { error: "Ce profil a déjà un essayage ce jour-là sur ce projet." };

  const { error } = await supabase.from("essayages").insert({
    figurant_id: figurantId,
    projet_id: projetId,
    date,
    statut: "proposé",
    essayage_journee_id: essayageJourneeId,
  });

  if (error) return { error: "Impossible d'ajouter ce profil à la journée." };
  revalidatePath("/essayages/journee");
  return { success: true };
}

export async function sendFigurantsToEssayage(
  figurantIds: string[],
  projetId: string,
  date: string,
  lieu: string | null
) {
  if (figurantIds.length === 0) return { error: "Aucun profil sélectionné." };
  const accessError = await checkProjetAccess(projetId);
  if (accessError) return { error: accessError };

  const personError = await checkVisibleFigurants(figurantIds);
  if (personError) return { error: personError };

  const supabase = createAdminClient();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Date invalide." };
  const journee = await journeePour(supabase, projetId, date);
  if (journee.error || !journee.id) return { error: journee.error ?? "Impossible de créer la journée d'essayage." };
  const propre = await lieuPropre(supabase, projetId, lieu, null);

  const { data: existing } = await supabase
    .from("essayages")
    .select("figurant_id")
    .eq("projet_id", projetId)
    .eq("date", date)
    .in("figurant_id", figurantIds);
  const existingIds = new Set((existing ?? []).map((e) => e.figurant_id));

  const toInsert = figurantIds
    .filter((id) => !existingIds.has(id))
    .map((figurant_id) => ({
      figurant_id,
      projet_id: projetId,
      date,
      lieu: propre.lieu,
      statut: "proposé" as const,
      essayage_journee_id: journee.id,
    }));

  if (toInsert.length > 0) {
    const { error } = await supabase.from("essayages").insert(toInsert);
    if (error) return { error: "Impossible d'envoyer ces profils à l'essayage." };
  }

  revalidatePath("/essayages");
  revalidatePath("/essayages/journee");
  revalidatePath("/bookings/documents");
  return { success: true, added: toInsert.length, skipped: existingIds.size };
}

export async function updateEssayageStatutInline(id: string, statut: EssayageStatut) {
  const supabase = createAdminClient();
  const accessError = await checkEssayageAccess(id);
  if (accessError) return { error: accessError };

  const { error } = await supabase.from("essayages").update({ statut }).eq("id", id);
  if (error) return { error: "Impossible de modifier le statut de cet essayage." };
  // Essayage fait : la base attribue le numéro de costume (sous verrou, voir la migration essayages_numeros).
  let numeroErreur = false;
  if (statut === "fait") {
    const { error: numeroError } = await supabase.rpc("attribuer_numero_costume", { p_essayage_id: id });
    numeroErreur = !!numeroError;
  }
  revalidatePath("/essayages/journee");
  revalidatePath("/bookings/documents");
  revalidatePath("/figurants");
  if (numeroErreur) return { error: "Statut enregistré, mais le numéro de costume n'a pas pu être attribué. Saisis-le à la main." };
}

// Numéro de costume saisi ou corrigé à la main (la costumière a parfois sa propre numérotation). Il vaut pour tous
// les essayages de la personne sur le projet, et ne peut pas être porté par deux personnes différentes.
export async function updateNumeroCostume(id: string, numero: string | null) {
  const accessError = await checkEssayageAccess(id);
  if (accessError) return { error: accessError };
  const valeur = (numero ?? "").trim().toUpperCase() || null;
  if (valeur && !/^[A-Z0-9][A-Z0-9 .\-]{0,11}$/.test(valeur)) {
    return { error: "Numéro de costume invalide : 12 caractères maximum, lettres et chiffres (ex. H12)." };
  }

  const supabase = createAdminClient();
  const { data: essayage } = await supabase.from("essayages").select("projet_id, figurant_id").eq("id", id).maybeSingle();
  if (!essayage) return { error: "Élément introuvable." };
  if (valeur) {
    const { data: pris } = await supabase
      .from("essayages")
      .select("id")
      .eq("projet_id", essayage.projet_id)
      .eq("numero_costume", valeur)
      .neq("figurant_id", essayage.figurant_id)
      .limit(1);
    if (pris?.length) return { error: `Le numéro ${valeur} est déjà porté par une autre personne sur ce projet.` };
  }
  const { error } = await supabase
    .from("essayages")
    .update({ numero_costume: valeur })
    .eq("projet_id", essayage.projet_id)
    .eq("figurant_id", essayage.figurant_id);
  if (error) return { error: "Impossible d'enregistrer le numéro de costume." };
  revalidatePath("/essayages/journee");
  revalidatePath("/bookings/documents");
  revalidatePath("/figurants");
}

export async function updateEssayageReponseRecue(id: string, reponse_recue: boolean) {
  const accessError = await checkEssayageAccess(id);
  if (accessError) return { error: accessError };

  const supabase = createAdminClient();
  const { error } = await supabase.from("essayages").update({ reponse_recue }).eq("id", id);
  if (error) return { error: "Impossible de modifier la réponse reçue." };
  revalidatePath("/essayages/journee");
}

export async function removeEssayageFromJournee(id: string) {
  const accessError = await checkEssayageAccess(id);
  if (accessError) return { error: accessError };

  const supabase = createAdminClient();
  const { error } = await supabase.from("essayages").delete().eq("id", id);
  if (error) return { error: "Impossible de retirer cet essayage." };
  revalidatePath("/essayages/journee");
}

// Déplace des profils d'une journée d'essayage vers une autre (existante ou
// nouvelle) — ex. "je suis le 24, je passe Nina et Paul le 25". Le créneau
// (propre à l'ancienne journée) est réinitialisé ; statut et notes restent.
export async function moveEssayagesToJournee(
  ids: string[],
  projetId: string,
  targetDate: string,
  targetLieu: string | null
) {
  if (ids.length === 0) return { error: "Sélectionne au moins un profil." };
  const accessError = await checkProjetAccess(projetId);
  if (accessError) return { error: accessError };

  const supabase = createAdminClient();
  const { data: toMove, error: selectionError } = await supabase.from("essayages").select("id, figurant_id, projet_id").in("id", ids);
  if (selectionError || !toMove || new Set(ids).size !== ids.length || toMove.length !== ids.length || toMove.some(e => e.projet_id !== projetId)) return { error: "La sélection contient des essayages non accessibles sur ce projet." };


  const { data: existingJournee } = await supabase
    .from("essayage_journees")
    .select("id")
    .eq("projet_id", projetId)
    .eq("date", targetDate)
    .maybeSingle();

  let journeeId = existingJournee?.id;
  if (!journeeId) {
    const { data: created, error: createError } = await supabase
      .from("essayage_journees")
      .insert({ projet_id: projetId, date: targetDate, lieu: targetLieu })
      .select("id")
      .single();
    if (createError || !created) return { error: createError?.message ?? "Impossible de créer la journée cible." };
    journeeId = created.id;
  }

  const { data: dejaPresents } = await supabase
    .from("essayages")
    .select("figurant_id")
    .eq("essayage_journee_id", journeeId);
  const dejaPresentIds = new Set((dejaPresents ?? []).map((e) => e.figurant_id));

  const moveIds = (toMove ?? []).filter((e) => !dejaPresentIds.has(e.figurant_id)).map((e) => e.id);
  const skipped = ids.length - moveIds.length;

  if (moveIds.length > 0) {
    const { error } = await supabase
      .from("essayages")
      .update({ date: targetDate, essayage_journee_id: journeeId, creneau_id: null })
      .in("id", moveIds);
    if (error) return { error: error.message };
  }

  revalidatePath("/essayages");
  revalidatePath("/essayages/journee");
  return { success: true as const, moved: moveIds.length, skipped };
}

export async function addCreneau(essayageJourneeId: string, _prevState: unknown, formData: FormData) {
  const accessError = await checkEssayageJourneeAccess(essayageJourneeId);
  if (accessError) return { error: accessError };

  const heureDebut = str(formData, "heure_debut");
  const heureFin = str(formData, "heure_fin");
  const capacite = Number(str(formData, "capacite") ?? "1");

  if (!heureDebut || !heureFin) return { error: "Heure de début et de fin obligatoires." };
  if (!Number.isInteger(capacite) || capacite < 1 || capacite > 10000) return { error: "Capacité invalide." };
  const formatHeure = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (!formatHeure.test(heureDebut) || !formatHeure.test(heureFin) || heureFin <= heureDebut) return { error: "Le créneau doit finir après son début." };

  const supabase = createAdminClient();
  const { error } = await supabase.from("essayage_creneaux").insert({
    essayage_journee_id: essayageJourneeId,
    heure_debut: heureDebut,
    heure_fin: heureFin,
    capacite,
  });

  if (error) return { error: error.message };
  revalidatePath("/essayages/journee");
  return { success: true };
}

export async function generateCreneaux(essayageJourneeId: string, _prevState: unknown, formData: FormData) {
  const accessError = await checkEssayageJourneeAccess(essayageJourneeId);
  if (accessError) return { error: accessError };

  const heureDebut = str(formData, "heure_debut");
  const heureFin = str(formData, "heure_fin");
  const dureeMinutes = Number(str(formData, "duree_minutes") ?? "60");
  const capacite = Number(str(formData, "capacite") ?? "3");

  if (!heureDebut || !heureFin) return { error: "Heure de début et de fin de journée obligatoires." };
  if (!Number.isInteger(dureeMinutes) || dureeMinutes < 5 || dureeMinutes > 1440) return { error: "Durée par créneau invalide." };
  if (!Number.isInteger(capacite) || capacite < 1 || capacite > 10000) return { error: "Capacité invalide." };

  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(heureDebut) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(heureFin)) return { error: "Heure invalide." };

  const [startH, startM] = heureDebut.split(":").map(Number);
  const [endH, endM] = heureFin.split(":").map(Number);
  const startTotal = startH * 60 + startM;
  const endTotal = endH * 60 + endM;

  if (!Number.isFinite(startTotal) || !Number.isFinite(endTotal) || endTotal <= startTotal) {
    return { error: "L'heure de fin doit être après l'heure de début." };
  }

  const supabase = createAdminClient();
  const { data: existing, error: existingError } = await supabase
    .from("essayage_creneaux")
    .select("heure_debut")
    .eq("essayage_journee_id", essayageJourneeId);
  if (existingError || !existing) return { error: "Impossible de vérifier les créneaux existants." };
  const existingSet = new Set((existing ?? []).map((c) => c.heure_debut.slice(0, 5)));

  function toHHMM(totalMinutes: number) {
    return `${String(Math.floor(totalMinutes / 60)).padStart(2, "0")}:${String(totalMinutes % 60).padStart(2, "0")}`;
  }

  const toInsert: { essayage_journee_id: string; heure_debut: string; heure_fin: string; capacite: number }[] = [];
  for (let t = startTotal; t + dureeMinutes <= endTotal; t += dureeMinutes) {
    const debut = toHHMM(t);
    if (existingSet.has(debut)) continue;
    toInsert.push({
      essayage_journee_id: essayageJourneeId,
      heure_debut: debut,
      heure_fin: toHHMM(t + dureeMinutes),
      capacite,
    });
  }

  if (toInsert.length === 0) {
    return { error: "Aucun nouveau créneau à créer (déjà existants ou plage horaire vide)." };
  }

  const { error } = await supabase.from("essayage_creneaux").insert(toInsert);
  if (error) return { error: error.message };

  revalidatePath("/essayages/journee");
  revalidatePath("/partage/essayages");
  return { success: true, count: toInsert.length };
}

export async function removeCreneau(creneauId: string): Promise<{ error?: string }> {
  const supabase = createAdminClient();
  const { data: creneau, error: lookupError } = await supabase
    .from("essayage_creneaux").select("essayage_journee_id").eq("id", creneauId).maybeSingle();
  if (lookupError || !creneau) return { error: "Impossible de vérifier ce créneau." };
  const accessError = await checkEssayageJourneeAccess(creneau.essayage_journee_id);
  if (accessError) return { error: accessError };
  const { error: updateError } = await supabase.from("essayages").update({ creneau_id: null }).eq("creneau_id", creneauId);
  if (updateError) return { error: "Impossible de retirer les profils du créneau." };
  const { error: deleteError } = await supabase.from("essayage_creneaux").delete().eq("id", creneauId);
  if (deleteError) {
    revalidatePath("/essayages/journee");
    return { error: "Les profils ont été retirés du créneau, mais sa suppression a échoué. Vérifie le planning." };
  }
  revalidatePath("/essayages/journee");
  return {};
}

export async function assignFigurantToCreneau(essayageId: string, creneauId: string | null) {
  const accessError = await checkEssayageAccess(essayageId);
  if (accessError) return { error: accessError };

  const supabase = createAdminClient();
  if (creneauId) {
    const [current, target] = await Promise.all([
      supabase.from("essayages").select("essayage_journee_id").eq("id", essayageId).maybeSingle(),
      supabase.from("essayage_creneaux").select("essayage_journee_id").eq("id", creneauId).maybeSingle(),
    ]);
    if (current.error || target.error || !current.data || !target.data || current.data.essayage_journee_id !== target.data.essayage_journee_id) return { error: "Le créneau doit appartenir à cette journée." };
  }
  const { error } = await supabase.from("essayages").update({ creneau_id: creneauId }).eq("id", essayageId);
  if (error) return { error: "Affectation du créneau impossible." };
  revalidatePath("/essayages/journee");
  revalidatePath("/partage/essayages");
}
