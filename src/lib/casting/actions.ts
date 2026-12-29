"use server";

import { contenuDuRole, nomDeRoleConfirme, suppressionDemandeLeNom } from "@/lib/casting/suppression-role";
import { mettreALaCorbeille, oublierCorbeille } from "@/lib/corbeille/corbeille";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkVisibleFigurants } from "@/lib/figurants/access";
import { marquerComedienEquipe } from "@/lib/figurants/comedien-equipe";
import { cleEquipeProjet } from "@/lib/bareme/equipe";
import { validateImageUpload, validatePdfUpload } from "@/lib/media/validate-upload";
import { checkProjetAccess, getCurrentProfile } from "@/lib/auth/session";
import { recordFigurantMessage } from "@/lib/candidats/messaging";
import { supprimerFichierPhotoSiOrphelin } from "@/lib/figurants/photos-fichiers";
import { countFigurantPhotos, insertFigurantPhoto, MAX_PHOTOS_PAR_FIGURANT } from "@/lib/figurants/photos";
import { getCachedSignedUrls } from "@/lib/supabase/signed-urls";
import { CASTING_STATUTS, type CategorieCachet, type CastingMode } from "./types";
import type { BookingStatut } from "@/lib/bookings/types";
import { castingStaffVideoPathValid } from "./upload-paths";
import { validateCastingBulkStatusRequest } from "./bulk-status";
import { libellePourNomDeFichier } from "./photos-profil";
import { decisionReouverture } from "./rouvrir-envoi";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { partenairesDuProjet } from "./partenaires";
import { emojiOnglet } from "@/lib/candidatures/onglets-affichage";
import type { CandidatureOnglet } from "@/lib/candidatures/types";
import { trierParNom } from "@/lib/noms";
import { ageOnDate } from "@/lib/minors/model";
import { getPhotosByFigurantId, getPhotosParCandidature, pickPortrait } from "@/lib/documents/data";

// Questions oui / non posées sur la page d'envoi : une par ligne.
function parseQuestions(formData: FormData): string[] {
  return String(formData.get("questions") ?? "")
    .split("\n")
    .map((q) => q.trim().slice(0, 200))
    .filter(Boolean)
    .slice(0, 10);
}

function parsePhotoLabels(formData: FormData): string[] {
  return formData
    .getAll("photo_label")
    .map((v) => String(v).trim())
    .filter(Boolean);
}

function parseCategorieCachet(formData: FormData): CategorieCachet {
  const v = String(formData.get("categorie_cachet") ?? "");
  return v === "silhouette" || v === "doublure" ? v : "role";
}

// Fiche « breakdown » montrée aux agents sur leur lien (vide = rien d'affiché).
function parseFicheAgents(formData: FormData) {
  const texte = (k: string, max: number) => String(formData.get(k) ?? "").trim().slice(0, max) || null;
  return {
    agents_description: texte("agents_description", 4000),
    agents_age: texte("agents_age", 60),
    agents_sequence: texte("agents_sequence", 60),
    agents_repliques: texte("agents_repliques", 20000),
    ouvert_agents: formData.get("ouvert_agents") === "on",
  };
}

function parseCastingMode(formData: FormData): CastingMode {
  return String(formData.get("mode") ?? "") === "presentiel" ? "presentiel" : "selftape";
}

// Date de fin optionnelle (période plutôt qu'un jour précis) — sans intérêt
// sans date de début, et jamais avant elle.
function parseDateTournageFin(formData: FormData, dateTournage: string | null): { value: string | null; error?: string } {
  const dateTournageFin = String(formData.get("date_tournage_fin") ?? "").trim() || null;
  if (!dateTournageFin || !dateTournage) return { value: null };
  if (dateTournageFin < dateTournage) return { value: null, error: "La date de fin doit être après la date de début." };
  return { value: dateTournageFin };
}

// Le PDF (ex. extrait de script) est un fichier déjà prêt qu'on upload tel
// quel — pas de génération, juste un stockage + jointure au mail à l'envoi.
async function uploadRolePdfIfProvided(
  supabase: ReturnType<typeof createAdminClient>,
  roleId: string,
  formData: FormData
): Promise<{ error?: string; pdf_storage_path?: string; pdf_filename?: string }> {
  const pdf = formData.get("pdf");
  if (!(pdf instanceof File) || pdf.size === 0) return {};
  const validated = await validatePdfUpload(pdf);
  if (validated.error) return { error: validated.error };

  const path = `${roleId}/${crypto.randomUUID()}.pdf`;
  const { error } = await supabase.storage.from("casting-role-documents").upload(path, pdf, {
    contentType: "application/pdf",
    upsert: false,
  });
  if (error) return { error: error.message };

  return { pdf_storage_path: path, pdf_filename: pdf.name };
}

export async function createCastingRole(
  projetId: string,
  _prevState: unknown,
  formData: FormData
): Promise<{ error?: string; success?: true; roleId?: string }> {
  const accessError = await checkProjetAccess(projetId);
  if (accessError) return { error: accessError };

  const nom = String(formData.get("nom") ?? "").trim();
  if (!nom) return { error: "Le nom du rôle est obligatoire." };

  const dateTournage = String(formData.get("date_tournage") ?? "").trim() || null;
  const dateTournageFin = parseDateTournageFin(formData, dateTournage);
  if (dateTournageFin.error) return { error: dateTournageFin.error };
  const dateLimiteEnvoi = String(formData.get("date_limite_envoi") ?? "").trim() || null;
  const categorieCachet = parseCategorieCachet(formData);
  const mode = parseCastingMode(formData);
  const nbVideos = Math.max(0, Number(formData.get("nb_videos") ?? 1) || 0);
  const photoLabels = parsePhotoLabels(formData);
  const demandeBandeDemo = formData.get("demande_bande_demo") === "on";
  const questions = parseQuestions(formData);
  const messageCorps = String(formData.get("message_corps") ?? "").trim() || null;
  const visiblePartage = formData.get("visible_partage") === "on";
  const ongletBrut = String(formData.get("onglet_id") ?? "").trim();

  const supabase = createAdminClient();
  // L'onglet ouvert au moment de la création, s'il appartient bien à ce projet.
  let ongletId: string | null = null;
  if (ongletBrut) {
    const { data: onglet } = await supabase
      .from("casting_onglets")
      .select("id")
      .eq("id", ongletBrut)
      .eq("projet_id", projetId)
      .maybeSingle();
    ongletId = onglet?.id ?? null;
  }
  // Nouveau rôle toujours en dernier dans l'ordre d'affichage — le staff
  // réordonne ensuite à la main si besoin (voir setCastingRolePosition).
  const { data: maxOrdreRow } = await supabase
    .from("casting_roles")
    .select("ordre")
    .eq("projet_id", projetId)
    .order("ordre", { ascending: false })
    .limit(1)
    .maybeSingle();
  const ordre = (maxOrdreRow?.ordre ?? -1) + 1;

  const { data: inserted, error } = await supabase
    .from("casting_roles")
    .insert({
      projet_id: projetId,
      nom,
      date_tournage: dateTournage,
      date_tournage_fin: dateTournageFin.value,
      date_limite_envoi: dateLimiteEnvoi,
      categorie_cachet: categorieCachet,
      ordre,
      mode,
      nb_videos: nbVideos,
      photo_labels: photoLabels,
      demande_bande_demo: demandeBandeDemo,
      questions,
      message_corps: messageCorps,
      visible_partage: visiblePartage,
      onglet_id: ongletId,
      ...parseFicheAgents(formData),
    })
    .select("id")
    .single();
  if (error) return { error: error.code === "23505" ? "Un rôle avec ce nom existe déjà sur ce projet." : error.message };

  // The optional PDF is uploaded separately after creation via the
  // authenticated /casting/roles/[roleId]/pdf route.

  revalidatePath("/casting");
  return { success: true, roleId: inserted.id };
}

export async function updateCastingRoleCalibration(
  roleId: string,
  _prevState: unknown,
  formData: FormData
): Promise<{ error?: string; success?: true; roleId?: string }> {
  const supabase = createAdminClient();
  const { data: role } = await supabase
    .from("casting_roles")
    .select("projet_id, pdf_storage_path")
    .eq("id", roleId)
    .maybeSingle();
  if (!role) return { error: "Rôle introuvable." };
  const accessError = await checkProjetAccess(role.projet_id);
  if (accessError) return { error: accessError };

  const nom = String(formData.get("nom") ?? "").trim();
  if (!nom) return { error: "Le nom du rôle est obligatoire." };

  const dateTournage = String(formData.get("date_tournage") ?? "").trim() || null;
  const dateTournageFin = parseDateTournageFin(formData, dateTournage);
  if (dateTournageFin.error) return { error: dateTournageFin.error };
  const dateLimiteEnvoi = String(formData.get("date_limite_envoi") ?? "").trim() || null;
  const categorieCachet = parseCategorieCachet(formData);
  const mode = parseCastingMode(formData);
  const nbVideos = Math.max(0, Number(formData.get("nb_videos") ?? 1) || 0);
  const photoLabels = parsePhotoLabels(formData);
  const demandeBandeDemo = formData.get("demande_bande_demo") === "on";
  const questions = parseQuestions(formData);
  const messageCorps = String(formData.get("message_corps") ?? "").trim() || null;
  const visiblePartage = formData.get("visible_partage") === "on";

  const removePdf = formData.get("remove_pdf") === "on";
  const pdfResult = await uploadRolePdfIfProvided(supabase, roleId, formData);
  if (pdfResult.error) return { error: pdfResult.error };

  const pdfPatch: { pdf_storage_path?: string | null; pdf_filename?: string | null } = {};
  if (pdfResult.pdf_storage_path) {
    if (role.pdf_storage_path) await supabase.storage.from("casting-role-documents").remove([role.pdf_storage_path]);
    pdfPatch.pdf_storage_path = pdfResult.pdf_storage_path;
    pdfPatch.pdf_filename = pdfResult.pdf_filename;
  } else if (removePdf && role.pdf_storage_path) {
    await supabase.storage.from("casting-role-documents").remove([role.pdf_storage_path]);
    pdfPatch.pdf_storage_path = null;
    pdfPatch.pdf_filename = null;
  }

  const { error } = await supabase
    .from("casting_roles")
    .update({
      nom,
      date_tournage: dateTournage,
      date_tournage_fin: dateTournageFin.value,
      date_limite_envoi: dateLimiteEnvoi,
      categorie_cachet: categorieCachet,
      mode,
      nb_videos: nbVideos,
      photo_labels: photoLabels,
      demande_bande_demo: demandeBandeDemo,
      questions,
      message_corps: messageCorps,
      visible_partage: visiblePartage,
      ...parseFicheAgents(formData),
      ...pdfPatch,
    })
    .eq("id", roleId);
  if (error) return { error: error.code === "23505" ? "Un rôle avec ce nom existe déjà sur ce projet." : error.message };

  revalidatePath("/casting");
  return { success: true };
}

// `nomSaisi` : le nom du rôle, écrit à la main dans la fenêtre de confirmation. Exigé dès que le rôle contient des
// profils ou des passages en présentiel (sécurité du 15/12/2026, voir suppression-role.ts) : sans lui, rien n'est supprimé.
export async function deleteCastingRole(
  roleId: string,
  nomSaisi?: string
): Promise<{ error?: string; confirmation?: { profils: number; presentiel: number } }> {
  const supabase = createAdminClient();
  const { data: role } = await supabase
    .from("casting_roles")
    .select("projet_id, nom, pdf_storage_path")
    .eq("id", roleId)
    .maybeSingle();
  if (!role) {
    revalidatePath("/casting"); // écran possiblement dépassé : la page est relue (plus de rechargement côté navigateur)
    return {};
  }
  const accessError = await checkProjetAccess(role.projet_id);
  if (accessError) return { error: accessError };

  const { data: entries, error: entriesError } = await supabase.from("casting_entries").select("video_storage_paths").eq("role_id", roleId);
  if (entriesError) return { error: "Impossible de lire les profils du rôle. Rien n'a été supprimé." };
  const { count: presentiel, error: presentielError } = await supabase
    .from("casting_presentiel_entries")
    .select("id", { count: "exact", head: true })
    .eq("role_id", roleId);
  if (presentielError) return { error: "Impossible de lire les passages en présentiel du rôle. Rien n'a été supprimé." };

  const profils = (entries ?? []).length;
  if (suppressionDemandeLeNom(profils, presentiel ?? 0) && !nomDeRoleConfirme(nomSaisi, role.nom)) {
    revalidatePath("/casting"); // l'écran d'où vient la demande montrait peut-être un rôle vide : il est relu
    return {
      error: `Ce rôle contient ${contenuDuRole(profils, presentiel ?? 0)}. Rien n'a été supprimé : pour le supprimer, écris son nom dans la fenêtre de confirmation.`,
      confirmation: { profils, presentiel: presentiel ?? 0 },
    };
  }
  const allPaths = (entries ?? []).flatMap((e) => e.video_storage_paths ?? []);

  // Corbeille de 30 jours (29/12/2026) : le rôle et tout ce qui part avec lui (profils, avis, envois de vidéos) sont
  // copiés avant la suppression, et se restaurent depuis « 🗑 Corbeille ». Sans copie, rien n'est supprimé.
  // Les vidéos et le PDF ne sont plus effacés ici : ils restent avec la copie et partent à sa purge.
  const copie = await mettreALaCorbeille(supabase, {
    genre: "role",
    projetId: role.projet_id,
    table: "casting_roles",
    ids: [roleId],
    titre: role.nom,
    detail: profils + (presentiel ?? 0) > 0 ? contenuDuRole(profils, presentiel ?? 0) : "Rôle vide",
    fichiers: [
      { bucket: "casting-videos", chemins: allPaths },
      { bucket: "casting-role-documents", chemins: role.pdf_storage_path ? [role.pdf_storage_path] : [] },
    ],
    auteurId: (await getCurrentProfile())?.id ?? null,
  });
  if (copie.error) return { error: `${copie.error} Rien n'a été supprimé ; réessaie.` };

  const { error: deleteError } = await supabase.from("casting_roles").delete().eq("id", roleId);
  if (deleteError) {
    await oublierCorbeille(supabase, copie.id);
    return { error: "La suppression du rôle a échoué. Rien n'a été supprimé ; réessaie." };
  }
  revalidatePath("/casting");
  return {};
}

// Crée juste l'entrée (avec son request_token) — n'envoie plus rien : le
// mail d'invitation part à la main, calibré dans le composeur de message du
// rôle (avec le token {lien}), pas automatiquement à l'ajout.
async function createCastingEntry(
  roleId: string,
  projetId: string,
  figurantId: string,
  entryMode: CastingMode,
  opts?: { bookingId?: string | null; candidatureId?: string | null }
): Promise<{ error?: string; created?: boolean }> {
  const personError = await checkVisibleFigurants([figurantId]);
  if (personError) return { error: personError };

  const supabase = createAdminClient();

  // Audit du 31/10/2026 : le booking et la candidature d'origine doivent appartenir au même projet que le rôle
  // (sinon des identifiants d'une autre équipe pouvaient être rattachés à l'entrée de casting).
  if (opts?.bookingId) {
    const { data: b } = await supabase.from("bookings").select("projet_id").eq("id", opts.bookingId).maybeSingle();
    if (!b || b.projet_id !== projetId) return { error: "Booking introuvable sur ce projet." };
  }
  if (opts?.candidatureId) {
    const { data: c } = await supabase.from("candidatures").select("annonces(projet_id)").eq("id", opts.candidatureId)
      .maybeSingle<{ annonces: { projet_id: string } | null }>();
    if (!c || c.annonces?.projet_id !== projetId) return { error: "Candidature introuvable sur ce projet." };
  }

  const { data: role } = await supabase.from("casting_roles").select("categorie_cachet").eq("id", roleId).maybeSingle();

  const { data: figurant } = await supabase
    .from("figurants")
    .select("prenom, nom, email, telephone, genre, est_comedien")
    .eq("id", figurantId)
    .maybeSingle();
  if (!figurant) return { error: "Profil introuvable." };
  // Un profil comédien·ne peut ne pas encore avoir d'email direct (on
  // passe par l'agent, ou l'info arrive plus tard) — pas de blocage ici.
  if (!figurant.email && !figurant.est_comedien) return { error: "Ce profil n'a pas d'email renseigné." };

  // Rôle "cachet rôle" : la personne reste sur SA fiche (compte, photos, disponibilités), cochée « aussi
  // comédien·ne » — plus de deuxième fiche comédien·ne sans compte ni photos (demande de Loïc, 07/12/2026).
  const targetFigurantId = figurantId;
  // Notée « comédien·ne de l'équipe du projet » ; elle reste visible des autres équipes dans la base commune.
  if (role?.categorie_cachet === "role" && !figurant.est_comedien) {
    await marquerComedienEquipe(supabase, figurantId, await cleEquipeProjet(supabase, projetId));
  }

  const { data: existing } = await supabase
    .from("casting_entries")
    .select("id")
    .eq("role_id", roleId)
    .eq("figurant_id", targetFigurantId)
    .maybeSingle();
  if (existing) return { created: false };

  // Qui l'a ajouté·e (Mathieu, Loïc…) : affiché sur la carte du Casting (demande de Loïc, 08/12/2026).
  const auteur = await getCurrentProfile();
  const { error } = await supabase.from("casting_entries").insert({
    projet_id: projetId,
    role_id: roleId,
    figurant_id: targetFigurantId,
    mode: entryMode,
    booking_id: opts?.bookingId ?? null,
    candidature_id: opts?.candidatureId ?? null,
    origine: "equipe",
    ajoute_par: auteur?.id ?? null,
  });
  if (error) return { error: error.message };

  return { created: true };
}

// Depuis la page Casting : ajoute un profil déjà choisi (base/booking/
// candidature en amont) à un rôle précis.
export async function addFigurantToCastingRole(
  roleId: string,
  figurantId: string,
  opts?: { bookingId?: string | null; candidatureId?: string | null }
): Promise<{ error?: string; success?: true }> {
  const supabase = createAdminClient();
  const { data: role } = await supabase.from("casting_roles").select("projet_id, mode").eq("id", roleId).maybeSingle();
  if (!role) return { error: "Rôle introuvable." };
  const accessError = await checkProjetAccess(role.projet_id);
  if (accessError) return { error: accessError };

  const result = await createCastingEntry(roleId, role.projet_id, figurantId, role.mode as CastingMode, opts);
  if (result.error) return { error: result.error };

  revalidatePath("/casting");
  return { success: true };
}

// Depuis Base Profils / Booking / Candidatures : liste les rôles déjà
// calibrés sur un projet, pour choisir lequel recevra la sélection — la
// date de tournage et le reste de la calibration restent réservés à la
// création du rôle depuis /casting, pas re-demandés ici.
export async function listCastingRolesForProjet(
  projetId: string
): Promise<{ error?: string; roles?: { id: string; nom: string; categorie_cachet: CategorieCachet }[] }> {
  const accessError = await checkProjetAccess(projetId);
  if (accessError) return { error: accessError };

  const supabase = createAdminClient();
  const { data } = await supabase
    .from("casting_roles")
    .select("id, nom, categorie_cachet")
    .eq("projet_id", projetId)
    .order("nom");

  return { roles: data ?? [] };
}

// Envoie une sélection de profils vers un rôle EXISTANT (choisi dans un
// déroulant côté UI) — plus de création de rôle à la volée par nom libre,
// qui pouvait dupliquer un rôle par faute de frappe ou écraser sa date de
// tournage déjà calibrée.
export async function addFigurantsToCastingRole(
  figurantIds: string[],
  roleId: string,
  // Depuis Candidatures : candidature d'origine de chaque personne, gardée sur l'entrée si elle est sur le même projet
  // que le rôle (sert notamment à retrouver le ou la partenaire d'un couple).
  candidatureIdByFigurant?: Record<string, string>
): Promise<{ error?: string; ok?: number; deja?: number; echecs?: number }> {
  if (figurantIds.length === 0) return { error: "Aucun profil sélectionné." };

  const supabase = createAdminClient();
  const { data: role } = await supabase.from("casting_roles").select("projet_id, mode").eq("id", roleId).maybeSingle();
  if (!role) return { error: "Rôle introuvable." };
  const accessError = await checkProjetAccess(role.projet_id);
  if (accessError) return { error: accessError };

  const personError = await checkVisibleFigurants(figurantIds);
  if (personError) return { error: personError };

  const candidatureRetenue = new Map<string, string>();
  const idsCandidatures = Object.values(candidatureIdByFigurant ?? {}).filter(Boolean).slice(0, 500);
  if (idsCandidatures.length > 0) {
    const { data: cands } = await supabase
      .from("candidatures")
      .select("id, figurant_id, annonces(projet_id)")
      .in("id", idsCandidatures)
      .returns<{ id: string; figurant_id: string; annonces: { projet_id: string } | null }[]>();
    for (const c of cands ?? []) {
      if (c.annonces?.projet_id === role.projet_id && candidatureIdByFigurant?.[c.figurant_id] === c.id) candidatureRetenue.set(c.figurant_id, c.id);
    }
  }

  let ok = 0;
  let deja = 0;
  let echecs = 0;
  for (const figurantId of figurantIds) {
    const candidatureId = candidatureRetenue.get(figurantId);
    const result = await createCastingEntry(roleId, role.projet_id, figurantId, role.mode as CastingMode, candidatureId ? { candidatureId } : undefined);
    if (result.error) echecs += 1;
    else if (result.created) ok += 1;
    else deja += 1;
  }

  revalidatePath("/casting");
  return { ok, deja, echecs };
}

export async function updateCastingEntryMode(entryId: string, mode: CastingMode): Promise<{ error?: string; success?: true }> {
  const supabase = createAdminClient();
  const { data: entry } = await supabase
    .from("casting_entries")
    .select("projet_id, role_id, figurant_id")
    .eq("id", entryId)
    .maybeSingle();
  if (!entry) return { error: "Introuvable." };
  const accessError = await checkProjetAccess(entry.projet_id);
  if (accessError) return { error: accessError };

  // Passé en selftape : le profil sort du planning présentiel de ce rôle (plus de jour ni d'heure).
  if (mode === "selftape") {
    const { error: sortie } = await supabase
      .from("casting_presentiel_entries")
      .delete()
      .eq("projet_id", entry.projet_id)
      .eq("role_id", entry.role_id)
      .eq("figurant_id", entry.figurant_id);
    if (sortie) {
      revalidatePath("/casting"); // écran possiblement dépassé : la page est relue (plus de rechargement côté navigateur)
      return { error: "Impossible de le·la sortir du présentiel." };
    }
  }

  const { error } = await supabase.from("casting_entries").update({ mode }).eq("id", entryId);
  if (error) return { error: error.message };

  revalidatePath("/casting");
  if (mode === "selftape") {
    revalidatePath("/casting/presentiel");
    revalidatePath("/casting/presentiel/journee");
  }
  return { success: true };
}

export async function updateCastingEntryNotes(entryId: string, notes: string): Promise<{ error?: string; success?: true }> {
  const supabase = createAdminClient();
  const { data: entry } = await supabase.from("casting_entries").select("projet_id").eq("id", entryId).maybeSingle();
  if (!entry) return { error: "Introuvable." };
  const accessError = await checkProjetAccess(entry.projet_id);
  if (accessError) return { error: accessError };

  const { error } = await supabase.from("casting_entries").update({ notes: notes.trim() || null }).eq("id", entryId);
  if (error) return { error: error.message };

  revalidatePath("/casting");
  return { success: true };
}

// Interrupteur indépendant du statut : "le réal peut voir ce profil sur le
// lien de partage" — jamais activé automatiquement à l'envoi, pour laisser
// le temps d'une relecture (voir finalizeCastingUpload).
export async function updateCastingEntryVisiblePartage(
  entryId: string,
  visible: boolean
): Promise<{ error?: string; success?: true }> {
  const supabase = createAdminClient();
  const { data: entry } = await supabase.from("casting_entries").select("projet_id").eq("id", entryId).maybeSingle();
  if (!entry) return { error: "Introuvable." };
  const accessError = await checkProjetAccess(entry.projet_id);
  if (accessError) return { error: accessError };

  const { error } = await supabase.from("casting_entries").update({ visible_partage: visible }).eq("id", entryId);
  if (error) return { error: error.message };

  revalidatePath("/casting");
  return { success: true };
}

// Photo affichée sur la vignette du profil dans ce rôle (null = choix
// automatique). Seulement une photo de ce profil.
export async function choisirVignetteCasting(
  entryId: string,
  photoId: string | null
): Promise<{ error?: string; success?: true }> {
  const supabase = createAdminClient();
  const { data: entry } = await supabase
    .from("casting_entries")
    .select("projet_id, figurant_id")
    .eq("id", entryId)
    .maybeSingle();
  if (!entry) return { error: "Introuvable." };
  const accessError = await checkProjetAccess(entry.projet_id);
  if (accessError) return { error: accessError };

  if (photoId) {
    const { data: photo } = await supabase.from("figurant_photos").select("figurant_id").eq("id", photoId).maybeSingle();
    if (!photo || photo.figurant_id !== entry.figurant_id) return { error: "Photo introuvable." };
  }

  const { error } = await supabase.from("casting_entries").update({ photo_vignette_id: photoId }).eq("id", entryId);
  if (error) return { error: error.message };

  revalidatePath("/casting");
  return { success: true };
}

// Ajout rapide d'une photo de profil depuis la carte du Casting (10/12/2026) : la photo devient un portrait de la
// fiche (visible partout : Base Profils, Présentiel, documents) et la photo de cette carte. Une photo par appel.
export async function ajouterPhotoCarteCasting(
  entryId: string,
  formData: FormData
): Promise<{ error?: string; success?: true }> {
  const file = formData.get("photo");
  if (!(file instanceof File) || file.size === 0) return { error: "Choisis une photo." };
  const supabase = createAdminClient();
  const { data: entry } = await supabase
    .from("casting_entries")
    .select("projet_id, figurant_id")
    .eq("id", entryId)
    .maybeSingle();
  if (!entry) return { error: "Introuvable." };
  const accessError = (await checkProjetAccess(entry.projet_id)) ?? (await checkVisibleFigurants([entry.figurant_id]));
  if (accessError) return { error: accessError };
  const existantes = await countFigurantPhotos(supabase, entry.figurant_id);
  if (existantes === null) return { error: "Impossible de vérifier le nombre de photos. Réessaie." };
  if (existantes >= MAX_PHOTOS_PAR_FIGURANT) return { error: `Maximum ${MAX_PHOTOS_PAR_FIGURANT} photos par profil.` };

  const ajout = await insertFigurantPhoto(supabase, entry.figurant_id, "portrait", file);
  if (ajout.error || !ajout.id) return { error: ajout.error ?? "Photo non enregistrée." };
  const { error } = await supabase.from("casting_entries").update({ photo_vignette_id: ajout.id }).eq("id", entryId);
  if (error) {
    revalidatePath("/casting"); // écran possiblement dépassé : la page est relue (plus de rechargement côté navigateur)
    return { error: "Photo ajoutée à la fiche, mais pas mise sur la carte. Choisis-la avec 🖼️." };
  }

  revalidatePath("/casting");
  revalidatePath(`/figurants/${entry.figurant_id}`);
  return { success: true };
}

// Bascule rapide, indépendante du reste du calibrage — pour ne pas rouvrir
// tout le formulaire "Calibrer" juste pour montrer/cacher un rôle entier
// sur le lien de partage réal.
export async function updateCastingRoleVisiblePartage(
  roleId: string,
  visible: boolean
): Promise<{ error?: string; success?: true }> {
  const supabase = createAdminClient();
  const { data: role } = await supabase.from("casting_roles").select("projet_id").eq("id", roleId).maybeSingle();
  if (!role) return { error: "Introuvable." };
  const accessError = await checkProjetAccess(role.projet_id);
  if (accessError) return { error: accessError };

  const { error } = await supabase.from("casting_roles").update({ visible_partage: visible }).eq("id", roleId);
  if (error) return { error: error.message };

  revalidatePath("/casting");
  return { success: true };
}

// Déplace un rôle à la position N (1 = premier) saisie directement par le
// staff — plus rapide que remonter cran par cran pour un gros écart. Les
// autres rôles se décalent et tout le projet est renuméroté 0..n-1 pour
// garder des numéros toujours contigus (jamais de doublon ni de trou).
export async function setCastingRolePosition(
  roleId: string,
  position: number
): Promise<{ error?: string; success?: true }> {
  const supabase = createAdminClient();
  const { data: role } = await supabase
    .from("casting_roles")
    .select("projet_id, categorie_cachet")
    .eq("id", roleId)
    .maybeSingle();
  if (!role) return { error: "Introuvable." };
  const accessError = await checkProjetAccess(role.projet_id);
  if (accessError) return { error: accessError };
  if (!Number.isFinite(position)) return { error: "Numéro invalide." };

  // Les numéros affichés sont ceux de la catégorie ouverte (Rôles, Silhouettes,
  // Doublures) : on réordonne cette catégorie, les autres gardent leur place.
  const { data: roles } = await supabase
    .from("casting_roles")
    .select("id, categorie_cachet")
    .eq("projet_id", role.projet_id)
    .order("ordre", { ascending: true })
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });
  const tous = roles ?? [];
  const membres = tous.filter((r) => r.categorie_cachet === role.categorie_cachet);
  const currentIndex = membres.findIndex((r) => r.id === roleId);
  if (currentIndex === -1) return { success: true };

  const targetIndex = Math.min(Math.max(Math.trunc(position) - 1, 0), membres.length - 1);
  if (targetIndex === currentIndex) return { success: true };

  const [moved] = membres.splice(currentIndex, 1);
  membres.splice(targetIndex, 0, moved);

  // Les places occupées par la catégorie sont réattribuées dans le nouvel ordre,
  // puis tout le projet est renuméroté 0..n-1 (jamais de doublon ni de trou).
  let suivant = 0;
  const finale = tous.map((r) => (r.categorie_cachet === role.categorie_cachet ? membres[suivant++] : r));
  const results = await Promise.all(finale.map((r, i) => supabase.from("casting_roles").update({ ordre: i }).eq("id", r.id)));
  const failed = results.find((r) => r.error);
  if (failed?.error) {
    revalidatePath("/casting"); // écran possiblement dépassé : la page est relue (plus de rechargement côté navigateur)
    return { error: failed.error.message };
  }

  revalidatePath("/casting");
  return { success: true };
}

// Rend visible (ou invisible) tous les profils d'un rôle en un clic — sans
// avoir à les sélectionner un par un, pour un rôle où tout est prêt à
// montrer au réal d'un coup.
export async function updateAllCastingEntriesVisiblePartage(
  roleId: string,
  visible: boolean
): Promise<{ error?: string; success?: true }> {
  const supabase = createAdminClient();
  const { data: role } = await supabase.from("casting_roles").select("projet_id").eq("id", roleId).maybeSingle();
  if (!role) return { error: "Introuvable." };
  const accessError = await checkProjetAccess(role.projet_id);
  if (accessError) return { error: accessError };

  const { error } = await supabase.from("casting_entries").update({ visible_partage: visible }).eq("role_id", roleId);
  if (error) return { error: error.message };

  revalidatePath("/casting");
  return { success: true };
}

// Rend visibles (ou invisibles) sur le lien réal plusieurs rôles d'un coup — ceux
// affichés à l'écran dans l'onglet ouvert. `profils` : fait de même pour tous
// les profils de ces rôles (sinon seuls les rôles changent).
export async function updateCastingRolesVisiblePartage(
  projetId: string,
  roleIds: string[],
  visible: boolean,
  profils = false
): Promise<{ error?: string; success?: true }> {
  const accessError = await checkProjetAccess(projetId);
  if (accessError) return { error: accessError };
  if (roleIds.length === 0) return { success: true };

  const supabase = createAdminClient();
  for (let i = 0; i < roleIds.length; i += 100) {
    const lot = roleIds.slice(i, i + 100);
    // Le projet est vérifié sur les rôles eux-mêmes : on n'écrit jamais ailleurs.
    const requete = profils
      ? supabase.from("casting_entries").update({ visible_partage: visible }).eq("projet_id", projetId).in("role_id", lot)
      : supabase.from("casting_roles").update({ visible_partage: visible }).eq("projet_id", projetId).in("id", lot);
    const { error } = await requete;
    if (error) return { error: error.message };
  }

  revalidatePath("/casting");
  return { success: true };
}

// Retire (ou remet) une photo ou une vidéo du lien réal, pour un profil. Rien
// n'est supprimé : le média reste dans la fiche, il n'est juste plus montré au
// réal. `cle` : « p:<id photo> » ou « v:<chemin vidéo> ».
export async function basculerMediaReel(
  entryId: string,
  cle: string,
  masque: boolean
): Promise<{ error?: string; success?: true }> {
  if (!/^[pv]:.{1,400}$/.test(cle)) return { error: "Média invalide." };
  const supabase = createAdminClient();
  const { data: entry } = await supabase
    .from("casting_entries")
    .select("projet_id, medias_masques")
    .eq("id", entryId)
    .maybeSingle();
  if (!entry) return { error: "Introuvable." };
  const accessError = await checkProjetAccess(entry.projet_id);
  if (accessError) return { error: accessError };

  const actuels: string[] = entry.medias_masques ?? [];
  const suivants = masque ? Array.from(new Set([...actuels, cle])) : actuels.filter((c) => c !== cle);
  const { error } = await supabase.from("casting_entries").update({ medias_masques: suivants }).eq("id", entryId);
  if (error) return { error: error.message };

  revalidatePath("/casting/apercu");
  return { success: true };
}

// Exclut (ou remet) une photo des documents du casting pour un profil : liste
// artistique, fiches rôles, distribution, fiches mensuration. Rien n'est supprimé.
export async function basculerPhotoDocuments(
  entryId: string,
  photoId: string,
  exclue: boolean
): Promise<{ error?: string; success?: true }> {
  if (!/^[0-9a-f-]{36}$/i.test(photoId)) return { error: "Photo invalide." };
  const supabase = createAdminClient();
  const { data: entry } = await supabase
    .from("casting_entries")
    .select("projet_id, photos_exclues_docs")
    .eq("id", entryId)
    .maybeSingle();
  if (!entry) return { error: "Introuvable." };
  const accessError = await checkProjetAccess(entry.projet_id);
  if (accessError) return { error: accessError };

  const actuelles: string[] = entry.photos_exclues_docs ?? [];
  const suivantes = exclue ? Array.from(new Set([...actuelles, photoId])) : actuelles.filter((id) => id !== photoId);
  const { error } = await supabase.from("casting_entries").update({ photos_exclues_docs: suivantes }).eq("id", entryId);
  if (error) return { error: error.message };

  revalidatePath("/casting/apercu");
  return { success: true };
}

// Photos existantes d'une personne qu'on peut reprendre pour un rôle : celles de
// son profil, et celles de ses candidatures (rangées par annonce). Les photos de
// véhicule et celles déjà reprises pour ce profil de casting sont écartées.
export type PhotoReprenable = { id: string; url: string; label: string };
export type GroupePhotosReprenables = { titre: string; photos: PhotoReprenable[] };

const LIBELLES_REPRISE: Record<string, string> = {
  portrait: "Portrait",
  pied: "En pied",
  selfie: "Selfie",
  autre: "Photo",
  tenue: "Essayage",
};

export async function listerPhotosReprenables(
  entryId: string
): Promise<{ groupes?: GroupePhotosReprenables[]; error?: string }> {
  const supabase = createAdminClient();
  const { data: entry } = await supabase.from("casting_entries").select("projet_id, figurant_id").eq("id", entryId).maybeSingle();
  if (!entry) return { error: "Introuvable." };
  const accessError = await checkProjetAccess(entry.projet_id);
  if (accessError) return { error: accessError };

  const [{ data: toutes }, { data: dejaReprises }, { data: candidatures }] = await Promise.all([
    supabase
      .from("figurant_photos")
      .select("id, type, storage_path, projet_id, casting_entry_id, created_at")
      .eq("figurant_id", entry.figurant_id)
      .order("created_at", { ascending: false }),
    supabase.from("figurant_photos").select("storage_path").eq("casting_entry_id", entryId),
    supabase.from("candidatures").select("id, annonces(titre)").eq("figurant_id", entry.figurant_id).order("created_at", { ascending: false }),
  ]);
  const dejaChemins = new Set((dejaReprises ?? []).map((p) => p.storage_path));
  const reprenables = (toutes ?? []).filter(
    (p) => p.type in LIBELLES_REPRISE && !p.casting_entry_id && !dejaChemins.has(p.storage_path) && (p.type !== "tenue" || p.projet_id === entry.projet_id)
  );
  const parId = new Map(reprenables.map((p) => [p.id, p]));

  const ids = (candidatures ?? []).map((c) => c.id);
  const { data: liens } = ids.length
    ? await supabase.from("candidature_photos").select("candidature_id, photo_id, ordre").in("candidature_id", ids).order("ordre")
    : { data: [] as { candidature_id: string; photo_id: string; ordre: number }[] };

  const dejaPlaces = new Set<string>();
  const groupesBruts: { titre: string; photos: typeof reprenables }[] = [];
  for (const c of candidatures ?? []) {
    const annonces = c.annonces as { titre: string } | { titre: string }[] | null;
    const titre = (Array.isArray(annonces) ? annonces[0]?.titre : annonces?.titre) ?? "annonce";
    const photos = (liens ?? [])
      .filter((l) => l.candidature_id === c.id && parId.has(l.photo_id) && !dejaPlaces.has(l.photo_id))
      .map((l) => parId.get(l.photo_id)!);
    photos.forEach((p) => dejaPlaces.add(p.id));
    if (photos.length > 0) groupesBruts.push({ titre: `Candidature · ${titre}`, photos });
  }
  const profil = reprenables.filter((p) => !dejaPlaces.has(p.id));
  const tous = [{ titre: "Photos du profil", photos: profil }, ...groupesBruts].filter((g) => g.photos.length > 0);

  const chemins = Array.from(new Set(tous.flatMap((g) => g.photos.map((p) => p.storage_path)))).sort();
  const urls = new Map((await getCachedSignedUrls("figurant-photos", chemins)).map((s) => [s.path, s.signedUrl ?? null]));
  const groupes: GroupePhotosReprenables[] = tous
    .map((g) => ({
      titre: g.titre,
      photos: g.photos.flatMap((p) => {
        const url = urls.get(p.storage_path);
        return url ? [{ id: p.id, url, label: LIBELLES_REPRISE[p.type] }] : [];
      }),
    }))
    .filter((g) => g.photos.length > 0);
  return { groupes };
}

// Reprend une photo du profil ou d'une candidature comme photo envoyée pour ce
// rôle (même fichier, rien n'est copié) : elle prend la place de l'étiquette
// choisie (« Portrait », « Pied »…) comme si la personne l'avait envoyée.
export async function reprendrePhotoPourRole(
  entryId: string,
  photoId: string,
  label: string
): Promise<{ error?: string; success?: true }> {
  const supabase = createAdminClient();
  const { data: entry } = await supabase.from("casting_entries").select("projet_id, figurant_id").eq("id", entryId).maybeSingle();
  if (!entry) return { error: "Introuvable." };
  const accessError = await checkProjetAccess(entry.projet_id);
  if (accessError) return { error: accessError };

  const nom = label.trim().slice(0, 60) || "Photo";
  const { data: photo } = await supabase
    .from("figurant_photos")
    .select("storage_path, type, figurant_id, casting_entry_id")
    .eq("id", photoId)
    .maybeSingle();
  if (!photo || photo.figurant_id !== entry.figurant_id || photo.casting_entry_id || !(photo.type in LIBELLES_REPRISE)) {
    return { error: "Photo introuvable sur ce profil." };
  }
  const { data: dejaLa } = await supabase
    .from("figurant_photos")
    .select("id")
    .eq("casting_entry_id", entryId)
    .eq("storage_path", photo.storage_path)
    .maybeSingle();
  if (dejaLa) return { error: "Cette photo est déjà sur ce profil." };

  const { error } = await supabase.from("figurant_photos").insert({
    figurant_id: entry.figurant_id,
    type: "casting",
    storage_path: photo.storage_path,
    projet_id: entry.projet_id,
    casting_entry_id: entryId,
    label: nom,
  });
  if (error) return { error: error.message };

  revalidatePath("/casting");
  return { success: true };
}

// Changement de statut groupé — depuis une sélection multiple sur la page
// Casting, plutôt que profil par profil.
export async function updateCastingEntriesStatutBulk(
  entryIds: string[],
  statut: BookingStatut
): Promise<{ error?: string; ok?: number }> {
  // Server Actions reçoivent des valeurs non fiables, même si TypeScript
  // annonce string[] / BookingStatut côté appelant.
  const validated = validateCastingBulkStatusRequest(entryIds, statut, CASTING_STATUTS.map((s) => s.value));
  if (!validated.ok) return { error: validated.error };

  const supabase = createAdminClient();
  const { data: entries, error: readError } = await supabase
    .from("casting_entries")
    .select("id, projet_id")
    .in("id", validated.ids);
  // Ne jamais poursuivre une mutation service_role si l'autorisation
  // n'a pas pu être entièrement établie.
  if (readError || !entries || entries.length !== validated.ids.length) {
    return { error: "Sélection impossible à vérifier. Actualise la page et réessaie." };
  }
  const projetIds = Array.from(new Set(entries.map((e) => e.projet_id)));
  for (const projetId of projetIds) {
    const accessError = await checkProjetAccess(projetId);
    if (accessError) return { error: accessError };
  }

  const { data: updated, error } = await supabase.from("casting_entries")
    .update({ statut })
    .in("id", validated.ids)
    .select("id");
  if (error) return { error: error.message };
  if (!updated || updated.length !== validated.ids.length) {
    revalidatePath("/casting"); // écran possiblement dépassé : la page est relue
    return { error: "Mise à jour incomplète. Actualise la page pour voir les statuts réels." };
  }

  revalidatePath("/casting");
  return { ok: updated.length };
}

export async function updateCastingEntryStatut(entryId: string, statut: BookingStatut): Promise<{ error?: string; success?: true }> {
  if (!CASTING_STATUTS.some((s) => s.value === statut)) return { error: "Statut invalide." };
  const supabase = createAdminClient();
  const { data: entry } = await supabase.from("casting_entries").select("projet_id").eq("id", entryId).maybeSingle();
  if (!entry) return { error: "Introuvable." };
  const accessError = await checkProjetAccess(entry.projet_id);
  if (accessError) return { error: accessError };

  const { error } = await supabase.from("casting_entries").update({ statut }).eq("id", entryId);
  if (error) return { error: error.message };

  revalidatePath("/casting");
  return { success: true };
}

// Rouvre l'envoi de profils qui ont déjà transmis leur selftape : leur lien, déjà envoyé, refonctionne. Les fichiers
// déjà reçus restent en place jusqu'à ce que la personne les remplace. Quel que soit le statut (il ne ferme plus rien).
export async function rouvrirEnvoiCasting(entryIds: string[]): Promise<{ error?: string; rouverts?: number }> {
  const ids = Array.isArray(entryIds) ? Array.from(new Set(entryIds.filter((id) => typeof id === "string"))) : [];
  if (ids.length === 0 || ids.length > 500) return { error: "Sélection invalide." };

  const supabase = createAdminClient();
  const { data: entries, error: readError } = await supabase
    .from("casting_entries")
    .select("id, projet_id, submitted_at, statut")
    .in("id", ids)
    .returns<{ id: string; projet_id: string; submitted_at: string | null; statut: BookingStatut }[]>();
  if (readError || !entries || entries.length !== ids.length) {
    return { error: "Sélection impossible à vérifier. Actualise la page et réessaie." };
  }
  for (const projetId of new Set(entries.map((e) => e.projet_id))) {
    const accessError = await checkProjetAccess(projetId);
    if (accessError) return { error: accessError };
  }

  const memeStatut: string[] = [];
  const repasseIncomplet: string[] = [];
  for (const e of entries) {
    const d = decisionReouverture(e);
    if (d.action === "rouvrir") (d.statut ? repasseIncomplet : memeStatut).push(e.id);
  }
  if (memeStatut.length > 0) {
    const { error } = await supabase.from("casting_entries").update({ submitted_at: null }).in("id", memeStatut);
    if (error) return { error: "Réouverture impossible : " + error.message };
  }
  if (repasseIncomplet.length > 0) {
    const { error } = await supabase.from("casting_entries").update({ submitted_at: null, statut: "proposé" }).in("id", repasseIncomplet);
    if (error) return { error: "Réouverture impossible : " + error.message };
  }

  revalidatePath("/casting");
  return { rouverts: memeStatut.length + repasseIncomplet.length };
}

// Déplace un profil d'un rôle à un autre du MÊME projet (ex. Louis, ajouté à « Chauffeur » alors qu'il joue le
// « Boulanger »). C'est la même entrée qui change de rôle : statut, notes, photos, vidéos, avis du réal et lien
// d'envoi suivent. Refusé si le profil est déjà dans le rôle visé (un profil n'y est qu'une fois).
export async function deplacerCastingEntry(
  entryId: string,
  roleCibleId: string
): Promise<{ error?: string; success?: true; roleNom?: string }> {
  const supabase = createAdminClient();
  const { data: entry } = await supabase
    .from("casting_entries")
    .select("id, projet_id, role_id, figurant_id")
    .eq("id", entryId)
    .maybeSingle();
  if (!entry) return { error: "Profil introuvable." };
  const accessError = await checkProjetAccess(entry.projet_id);
  if (accessError) return { error: accessError };
  if (entry.role_id === roleCibleId) return { error: "Ce profil est déjà dans ce rôle." };

  const { data: cible } = await supabase.from("casting_roles").select("id, nom, projet_id").eq("id", roleCibleId).maybeSingle();
  if (!cible || cible.projet_id !== entry.projet_id) return { error: "Rôle introuvable dans ce projet." };

  const { data: dejaLa, error: lectureError } = await supabase
    .from("casting_entries")
    .select("id")
    .eq("role_id", roleCibleId)
    .eq("figurant_id", entry.figurant_id)
    .maybeSingle();
  if (lectureError) return { error: "Vérification impossible, réessaie." };
  if (dejaLa) return { error: `Ce profil est déjà dans « ${cible.nom} ». Retire-le de l'un des deux rôles plutôt que de le déplacer.` };

  const { data: modifie, error } = await supabase
    .from("casting_entries")
    .update({ role_id: roleCibleId })
    .eq("id", entryId)
    .eq("role_id", entry.role_id)
    .select("id");
  if (error) {
    if (error.code === "23505") {
      revalidatePath("/casting"); // écran possiblement dépassé : la page est relue (plus de rechargement côté navigateur)
      return { error: `Ce profil est déjà dans « ${cible.nom} ».` };
    }
    return { error: "Le déplacement a échoué ; réessaie." };
  }
  if (!modifie || modifie.length === 0) {
    revalidatePath("/casting"); // écran possiblement dépassé : la page est relue (plus de rechargement côté navigateur)
    return { error: "Le profil vient de changer de rôle : recharge la page." };
  }

  revalidatePath("/casting");
  return { success: true, roleNom: cible.nom };
}

// Barre de sélection du casting : « ↪ Déplacer / Ajouter » pour plusieurs profils d'un coup, vers des rôles du MÊME projet.
// - deplacer : un seul rôle visé ; chaque entrée change de rôle avec tout ce qu'elle porte (statut, notes, photos,
//   vidéos, avis du réal, lien d'envoi), comme deplacerCastingEntry.
// - ajouter : un ou plusieurs rôles visés ; le profil reste dans son rôle et entre en plus dans les autres, comme un
//   ajout depuis la Base Profils (nouvelle entrée, statut de départ, candidature d'origine gardée).
// Un profil déjà présent dans un rôle visé y est laissé tel quel (compté dans « deja »).
export async function deplacerOuAjouterCastingEntries(
  entryIds: string[],
  roleCibleIds: string[],
  action: "deplacer" | "ajouter"
): Promise<{ error?: string; ok?: number; deja?: number; echecs?: number }> {
  const ids = Array.from(new Set(Array.isArray(entryIds) ? entryIds.filter((i) => typeof i === "string") : []));
  const roles = Array.from(new Set(Array.isArray(roleCibleIds) ? roleCibleIds.filter((i) => typeof i === "string") : []));
  if (ids.length === 0) return { error: "Aucun profil sélectionné." };
  if (ids.length > 500) return { error: "500 profils au maximum à la fois." };
  if (action !== "deplacer" && action !== "ajouter") return { error: "Action inconnue." };
  if (roles.length === 0) return { error: "Choisis un rôle." };
  if (action === "deplacer" && roles.length !== 1) return { error: "Choisis un seul rôle où les déplacer." };
  if (roles.length > 50) return { error: "Trop de rôles choisis." };

  const supabase = createAdminClient();
  const { data: entries, error: lectureEntrees } = await supabase
    .from("casting_entries")
    .select("id, projet_id, role_id, figurant_id, candidature_id")
    .in("id", ids);
  if (lectureEntrees) return { error: "Lecture des profils impossible, réessaie." };
  if (!entries || entries.length === 0) return { error: "Profils introuvables." };
  const projetId = entries[0].projet_id;
  if (entries.some((e) => e.projet_id !== projetId)) return { error: "Les profils doivent venir du même projet." };
  const accessError = await checkProjetAccess(projetId);
  if (accessError) return { error: accessError };

  const { data: cibles } = await supabase.from("casting_roles").select("id, projet_id, mode").in("id", roles);
  if (!cibles || cibles.length !== roles.length || cibles.some((r) => r.projet_id !== projetId)) {
    return { error: "Rôle introuvable dans ce projet." };
  }

  // Profils déjà présents dans les rôles visés : laissés tels quels.
  const figurantIds = Array.from(new Set(entries.map((e) => e.figurant_id)));
  const { data: presents, error: lecturePresents } = await supabase
    .from("casting_entries")
    .select("role_id, figurant_id")
    .in("role_id", roles)
    .in("figurant_id", figurantIds);
  if (lecturePresents) return { error: "Vérification impossible, réessaie." };
  const dejaLa = new Set((presents ?? []).map((p) => `${p.role_id}|${p.figurant_id}`));

  let ok = 0;
  let deja = 0;
  let echecs = 0;
  if (action === "deplacer") {
    const cible = roles[0];
    for (const e of entries) {
      if (e.role_id === cible || dejaLa.has(`${cible}|${e.figurant_id}`)) {
        deja++;
        continue;
      }
      const { data: modifie, error } = await supabase
        .from("casting_entries")
        .update({ role_id: cible })
        .eq("id", e.id)
        .eq("role_id", e.role_id)
        .select("id");
      if (error?.code === "23505") deja++;
      else if (error || !modifie || modifie.length === 0) echecs++;
      else {
        ok++;
        dejaLa.add(`${cible}|${e.figurant_id}`);
      }
    }
  } else {
    for (const r of cibles) {
      for (const e of entries) {
        if (e.role_id === r.id || dejaLa.has(`${r.id}|${e.figurant_id}`)) {
          deja++;
          continue;
        }
        const res = await createCastingEntry(r.id, projetId, e.figurant_id, r.mode as CastingMode, e.candidature_id ? { candidatureId: e.candidature_id } : undefined);
        if (res.error) echecs++;
        else if (res.created) ok++;
        else deja++;
        dejaLa.add(`${r.id}|${e.figurant_id}`);
      }
    }
  }

  revalidatePath("/casting");
  return { ok, deja, echecs };
}

export async function deleteCastingEntry(entryId: string): Promise<{ error?: string }> {
  const supabase = createAdminClient();
  const { data: entry } = await supabase
    .from("casting_entries")
    .select("projet_id, video_storage_paths")
    .eq("id", entryId)
    .maybeSingle();
  if (!entry) {
    revalidatePath("/casting"); // écran possiblement dépassé : la page est relue (plus de rechargement côté navigateur)
    return {};
  }
  const accessError = await checkProjetAccess(entry.projet_id);
  if (accessError) return { error: accessError };

  const { error: deleteError } = await supabase.from("casting_entries").delete().eq("id", entryId);
  if (deleteError) return { error: "Le retrait du profil a échoué ; réessaie." };
  if (entry.video_storage_paths?.length) {
    await supabase.storage.from("casting-videos").remove(entry.video_storage_paths);
  }
  revalidatePath("/casting");
  return {};
}

// Retire une photo envoyée par le candidat (staff seulement) — pour laisser
// la place à un remplacement via addCastingPhoto, ex. si la photo envoyée
// est floue ou ne correspond pas au libellé demandé.
export async function deleteCastingPhoto(photoId: string): Promise<{ error?: string }> {
  const supabase = createAdminClient();
  const { data: photo } = await supabase
    .from("figurant_photos")
    .select("storage_path, casting_entry_id")
    .eq("id", photoId)
    .maybeSingle();
  if (!photo?.casting_entry_id) {
    revalidatePath("/casting"); // écran possiblement dépassé : la page est relue (plus de rechargement côté navigateur)
    return {};
  }

  const { data: entry } = await supabase
    .from("casting_entries")
    .select("projet_id")
    .eq("id", photo.casting_entry_id)
    .maybeSingle();
  if (!entry) {
    revalidatePath("/casting"); // écran possiblement dépassé : la page est relue (plus de rechargement côté navigateur)
    return {};
  }
  const accessError = await checkProjetAccess(entry.projet_id);
  if (accessError) return { error: accessError };

  const { error: deleteError } = await supabase.from("figurant_photos").delete().eq("id", photoId);
  if (deleteError) return { error: "Le retrait de la photo a échoué ; réessaie." };
  // Une photo reprise du profil partage son fichier avec la fiche : on ne l'efface que s'il est orphelin.
  await supprimerFichierPhotoSiOrphelin(supabase, photo.storage_path);
  revalidatePath("/casting");
  return {};
}

// Ajoute (ou remplace, une fois l'ancienne retirée) une photo pour un
// libellé donné, à la place du candidat — staff seulement, upload direct
// via Server Action (photos toujours petites, pas de risque de timeout).
export async function addCastingPhoto(
  entryId: string,
  label: string,
  formData: FormData
): Promise<{ error?: string; success?: true }> {
  const supabase = createAdminClient();
  const { data: entry } = await supabase
    .from("casting_entries")
    .select("projet_id, figurant_id")
    .eq("id", entryId)
    .maybeSingle();
  if (!entry) return { error: "Introuvable." };
  const accessError = await checkProjetAccess(entry.projet_id);
  if (accessError) return { error: accessError };

  const photo = formData.get("photo");
  if (!(photo instanceof File) || photo.size === 0) return { error: "Choisis une image." };

  const validated = await validateImageUpload(photo);
  if (validated.error) return { error: validated.error };
  const ext = validated.extension;
  const path = `${entry.figurant_id}/staff-casting-${libellePourNomDeFichier(label)}-${crypto.randomUUID()}.${ext}`;
  const { error: uploadError } = await supabase.storage
    .from("figurant-photos")
    .upload(path, photo, { contentType: validated.mimeType, upsert: false });
  if (uploadError) return { error: uploadError.message };

  const { error } = await supabase.from("figurant_photos").insert({
    figurant_id: entry.figurant_id,
    type: "casting",
    storage_path: path,
    projet_id: entry.projet_id,
    casting_entry_id: entryId,
    label,
  });
  if (error) {
    await supabase.storage.from("figurant-photos").remove([path]);
    return { error: error.message };
  }

  revalidatePath("/casting");
  return { success: true };
}

// Retire une vidéo précise d'une entrée (staff seulement) — le candidat
// peut en avoir envoyé plusieurs si le rôle en demandait plusieurs.
export async function removeCastingVideo(entryId: string, path: string) {
  const supabase = createAdminClient();
  const { data: entry } = await supabase
    .from("casting_entries")
    .select("projet_id, video_storage_paths, video_labels")
    .eq("id", entryId)
    .maybeSingle();
  if (!entry) return;
  const accessError = await checkProjetAccess(entry.projet_id);
  if (accessError) throw new Error(accessError);

  const paths: string[] = entry.video_storage_paths ?? [];
  if (!paths.includes(path)) throw new Error("Cette vidéo n’appartient pas à cette entrée.");
  const { data: otherReferences, error: referencesError } = await supabase.from("casting_entries")
    .select("id").contains("video_storage_paths", [path]).neq("id", entryId).limit(1);
  if (referencesError) throw new Error("Impossible de vérifier l’utilisation du fichier. Aucun retrait confirmé.");
  if (!otherReferences?.length) {
    const { error: storageError } = await supabase.storage.from("casting-videos").remove([path]);
    if (storageError) throw new Error("La vidéo n’a pas pu être retirée du stockage.");
  }
  const labels: string[] = entry.video_labels ?? [];
  const remainingPaths = paths.filter((p) => p !== path);
  const remainingLabels = paths.flatMap((p, index) => p !== path ? [labels[index] || `Vidéo ${index + 1}`] : []);
  const { error: updateError } = await supabase
    .from("casting_entries")
    .update({ video_storage_paths: remainingPaths, video_labels: remainingLabels })
    .eq("id", entryId);
  if (updateError) throw new Error("Le fichier a été retiré, mais sa référence n’a pas pu être mise à jour. Recharge et réessaie.");
  revalidatePath("/casting");
}

// Prépare un envoi direct navigateur -> Storage pour une vidéo de
// remplacement (staff seulement) — même mécanisme que le formulaire
// candidat (createCastingUploadSlot), pour ne pas re-timeout sur une vidéo
// lourde envoyée depuis la fonction serveur.
export async function createStaffCastingVideoSlot(
  entryId: string
): Promise<{ bucket?: string; path?: string; token?: string; error?: string }> {
  const supabase = createAdminClient();
  const { data: entry } = await supabase
    .from("casting_entries")
    .select("projet_id, figurant_id")
    .eq("id", entryId)
    .maybeSingle();
  if (!entry) return { error: "Introuvable." };
  const accessError = await checkProjetAccess(entry.projet_id);
  if (accessError) return { error: accessError };

  const path = `${entry.figurant_id}/${entryId}-video-${crypto.randomUUID()}.mp4`;
  const { data, error } = await supabase.storage.from("casting-videos").createSignedUploadUrl(path);
  if (error || !data) return { error: "Impossible de préparer l’envoi. Réessaie." };

  return { bucket: "casting-videos", path: data.path, token: data.token };
}

// Finalise l'ajout de la vidéo une fois le fichier envoyé à Storage via le
// slot signé ci-dessus.
export async function addCastingVideo(
  entryId: string,
  path: string,
  label?: string
): Promise<{ error?: string; success?: true }> {
  const supabase = createAdminClient();
  const { data: entry } = await supabase
    .from("casting_entries")
    .select("projet_id, figurant_id, video_storage_paths, video_labels")
    .eq("id", entryId)
    .maybeSingle();
  if (!entry) return { error: "Introuvable." };
  const accessError = await checkProjetAccess(entry.projet_id);
  if (accessError) return { error: accessError };

  if (!castingStaffVideoPathValid(path, entry.figurant_id, entryId)) return { error: "Chemin vidéo non autorisé pour cette entrée." };
  if ((entry.video_storage_paths ?? []).includes(path)) { revalidatePath("/casting"); return { success: true }; }
  const { error: storageError } = await supabase.storage.from("casting-videos").info(path);
  if (storageError) return { error: "La vidéo n’a pas été retrouvée dans le stockage." };
  const paths = [...(entry.video_storage_paths ?? []), path];
  const labels = (entry.video_storage_paths ?? []).map((_: string, index: number) => entry.video_labels?.[index] || `Vidéo ${index + 1}`);
  labels.push(typeof label === "string" && label.trim() ? label.trim().slice(0, 200) : `Vidéo ${paths.length}`);
  const { error } = await supabase
    .from("casting_entries")
    .update({ video_storage_paths: paths, video_labels: labels })
    .eq("id", entryId);
  if (error) return { error: error.message };

  revalidatePath("/casting");
  return { success: true };
}

// Renomme une vidéo déjà envoyée (le nom saisi à l'ajout n'est pas figé —
// même logique d'index aligné sur video_storage_paths que addCastingVideo).
export async function updateCastingVideoLabel(
  entryId: string,
  path: string,
  label: string
): Promise<{ error?: string; success?: true }> {
  const supabase = createAdminClient();
  const { data: entry } = await supabase
    .from("casting_entries")
    .select("projet_id, video_storage_paths, video_labels")
    .eq("id", entryId)
    .maybeSingle();
  if (!entry) return { error: "Introuvable." };
  const accessError = await checkProjetAccess(entry.projet_id);
  if (accessError) return { error: accessError };

  const paths: string[] = entry.video_storage_paths ?? [];
  const index = paths.indexOf(path);
  if (index === -1) return { error: "Vidéo introuvable." };
  // Un nom par vidéo, alignés sur les chemins (les vidéos jamais renommées n'ont pas de nom enregistré : on écrit
  // celui qu'on affiche, pour qu'il ne glisse pas sur une autre vidéo).
  const labels = paths.map((_, i) => entry.video_labels?.[i] || `Vidéo ${i + 1}`);
  labels[index] = label.trim().slice(0, 200) || `Vidéo ${index + 1}`;
  const { error } = await supabase.from("casting_entries").update({ video_labels: labels }).eq("id", entryId);
  if (error) return { error: error.message };

  revalidatePath("/casting");
  return { success: true };
}

// Réordonne une vidéo (numéro saisi par le staff) — déplace le path ET le
// label ensemble pour rester alignés par index (même principe que
// setCastingRolePosition pour l'ordre des rôles).
export async function setCastingVideoPosition(
  entryId: string,
  path: string,
  position: number
): Promise<{ error?: string; success?: true }> {
  const supabase = createAdminClient();
  const { data: entry } = await supabase
    .from("casting_entries")
    .select("projet_id, video_storage_paths, video_labels")
    .eq("id", entryId)
    .maybeSingle();
  if (!entry) return { error: "Introuvable." };
  const accessError = await checkProjetAccess(entry.projet_id);
  if (accessError) return { error: accessError };

  const paths: string[] = [...(entry.video_storage_paths ?? [])];
  // Noms complétés avant de déplacer (16/12/2026) : une liste de noms plus courte que la liste des vidéos faisait
  // glisser un nom sur une autre vidéo. Chaque vidéo garde le nom qu'on lui voyait.
  const labels: string[] = paths.map((_, i) => entry.video_labels?.[i] || `Vidéo ${i + 1}`);
  const currentIndex = paths.indexOf(path);
  if (currentIndex === -1) return { error: "Vidéo introuvable." };
  const targetIndex = Math.min(Math.max(Math.trunc(position) - 1, 0), paths.length - 1);
  if (targetIndex === currentIndex) return { success: true };

  const [movedPath] = paths.splice(currentIndex, 1);
  paths.splice(targetIndex, 0, movedPath);
  const [movedLabel] = labels.splice(currentIndex, 1);
  labels.splice(targetIndex, 0, movedLabel ?? "");

  const { error } = await supabase
    .from("casting_entries")
    .update({ video_storage_paths: paths, video_labels: labels })
    .eq("id", entryId);
  if (error) return { error: error.message };

  revalidatePath("/casting");
  return { success: true };
}

async function roleAttachment(path: string, projetId?: string | null): Promise<{ error?: string; attachments?: { filename: string; content: Buffer }[] }> {
  if (!(await getCurrentProfile())) return { error: "Non autorisé." };
  const supabase = createAdminClient();
  const { data: role, error } = await supabase.from("casting_roles").select("id, projet_id, pdf_storage_path, pdf_filename").eq("pdf_storage_path", path).maybeSingle();
  if (error || !role || (projetId && role.projet_id !== projetId) || !path.startsWith(`${role.id}/`) || !path.endsWith(".pdf")) return { error: "Document de rôle introuvable." };
  const denied = await checkProjetAccess(role.projet_id);
  if (denied) return { error: denied };
  const { data: file, error: downloadError } = await supabase.storage.from("casting-role-documents").download(role.pdf_storage_path);
  if (downloadError || !file) return { error: "Téléchargement du document impossible." };
  return { attachments: [{ filename: role.pdf_filename || "document.pdf", content: Buffer.from(await file.arrayBuffer()) }] };
}

export async function recordCastingMessage(
  figurantId: string,
  corps: string,
  email: string | null | undefined,
  subject: string,
  projetId: string | null | undefined,
  opts?: { agentEmail?: string | null; rolePdfPath?: string | null; rolePdfFilename?: string | null; html?: string }
) {
  if (!(await getCurrentProfile())) return { error: "Non autorisé." };
  const attachment = opts?.rolePdfPath ? await roleAttachment(opts.rolePdfPath, projetId) : {};
  if (attachment.error) return { error: attachment.error };
  const attachments = attachment.attachments;

  return recordFigurantMessage({
    figurantId,
    corps,
    categorie: "casting",
    email,
    cc: opts?.agentEmail,
    html: opts?.html,
    subject,
    projetId,
    attachments,
  });
}

// Version groupée de recordCastingMessage : télécharge le PDF du rôle une
// seule fois pour tout l'envoi, au lieu d'un téléchargement par destinataire
// (gros contributeur d'egress inutile sur les envois à un rôle entier).
export async function recordCastingMessagesBulk(
  entries: {
    figurantId: string;
    email: string | null;
    agentEmail?: string | null;
    subject: string;
    corps: string;
    html?: string;
  }[],
  projetId: string | null | undefined,
  opts?: { rolePdfPath?: string | null; rolePdfFilename?: string | null }
): Promise<{ results: { figurantId: string; error?: string }[] }> {
  if (!(await getCurrentProfile())) return { results: entries.map(e => ({ figurantId: e.figurantId, error: "Non autorisé." })) };
  const attachment = opts?.rolePdfPath ? await roleAttachment(opts.rolePdfPath, projetId) : {};
  if (attachment.error) return { results: entries.map(e => ({ figurantId: e.figurantId, error: attachment.error })) };
  const attachments = attachment.attachments;

  const results: { figurantId: string; error?: string }[] = [];
  for (const e of entries) {
    const result = await recordFigurantMessage({
      figurantId: e.figurantId,
      corps: e.corps,
      categorie: "casting",
      email: e.email,
      cc: e.agentEmail,
      html: e.html,
      subject: e.subject,
      projetId,
      attachments,
    });
    results.push({ figurantId: e.figurantId, error: result?.error });
  }
  return { results };
}

// ----- Ajouter à un rôle les personnes qui ont postulé à une annonce -----

export type CandidatAnnonce = {
  candidatureId: string;
  figurantId: string;
  prenom: string;
  nom: string;
  message: string | null;
  dejaDansRole: boolean;
  // Résumé du profil, pour reconnaître la personne sans ouvrir sa fiche.
  age: number | null;
  tailleCm: number | null;
  poidsKg: number | null;
  genre: string | null;
  ville: string | null;
  estComedien: boolean;
  // Candidature à deux : « Prénom NOM » du ou de la partenaire.
  partenaire: string | null;
  // Onglet de Candidatures où la personne est rangée (null = À trier).
  ongletId: string | null;
};
// Onglets du classeur de Candidatures pour cette annonce, dans l'ordre (le dernier peut être OUT : `out`).
export type OngletAnnonce = { id: string; label: string; out: boolean };
export type AnnonceAvecCandidats = { id: string; titre: string; onglets: OngletAnnonce[]; candidats: CandidatAnnonce[] };

// Les annonces du projet du rôle, avec leurs candidat·es (ordre alphabétique) ; ceux qui sont déjà dans le rôle sont
// signalés. Lecture par paquets : une annonce peut dépasser les 1000 lignes que PostgREST renvoie d'un coup.
export async function listerCandidatsPourRole(roleId: string): Promise<{ error?: string; annonces?: AnnonceAvecCandidats[] }> {
  const supabase = createAdminClient();
  const { data: role } = await supabase.from("casting_roles").select("projet_id").eq("id", roleId).maybeSingle();
  if (!role) return { error: "Rôle introuvable." };
  const accessError = await checkProjetAccess(role.projet_id);
  if (accessError) return { error: accessError };

  const { data: annonces } = await supabase
    .from("annonces")
    .select("id, titre")
    .eq("projet_id", role.projet_id)
    .order("created_at", { ascending: false })
    .returns<{ id: string; titre: string }[]>();
  if (!annonces || annonces.length === 0) return { annonces: [] };

  const { data: entrees } = await supabase.from("casting_entries").select("figurant_id, candidature_id").eq("role_id", roleId);
  const figurantsDedans = new Set((entrees ?? []).map((e) => e.figurant_id));
  const candidaturesDedans = new Set((entrees ?? []).map((e) => e.candidature_id).filter(Boolean));

  type LigneCandidat = {
    id: string;
    figurant_id: string;
    annonce_id: string;
    onglet_id: string | null;
    message: string | null;
    date_naissance: string | null;
    figurants: {
      prenom: string;
      nom: string;
      date_naissance: string | null;
      taille_cm: number | null;
      poids_kg: number | null;
      genre: string | null;
      ville: string | null;
      est_comedien: boolean;
    } | null;
  };
  const { data: lignes, error } = await fetchAll<LigneCandidat>((a, b) =>
    supabase
      .from("candidatures")
      .select("id, figurant_id, annonce_id, onglet_id, message, date_naissance, figurants(prenom, nom, date_naissance, taille_cm, poids_kg, genre, ville, est_comedien)")
      .in("annonce_id", annonces.map((x) => x.id))
      .order("created_at")
      .order("id")
      .range(a, b)
      .returns<LigneCandidat[]>()
  );
  if (error) return { error: "Impossible de charger les candidatures." };
  const { parCandidature } = await partenairesDuProjet(role.projet_id);

  // Onglets de Candidatures (communs + propres à chaque annonce), même ordre que le classeur : rangement, journées, OUT.
  const { data: ongletsLus } = await supabase
    .from("candidature_onglets")
    .select("id, nom, couleur, fixe, ordre, annonce_id, annonce_date_id")
    .or(`annonce_id.is.null,annonce_id.in.(${annonces.map((a) => a.id).join(",")})`)
    .order("ordre")
    .returns<CandidatureOnglet[]>();
  const ongletsDe = (annonceId: string): OngletAnnonce[] => {
    const tous = (ongletsLus ?? []).filter((o) => o.annonce_id === null || o.annonce_id === annonceId);
    return [
      ...tous.filter((o) => !o.fixe && !o.annonce_date_id),
      ...tous.filter((o) => !o.fixe && o.annonce_date_id),
      ...tous.filter((o) => o.fixe),
    ].map((o) => ({ id: o.id, label: `${emojiOnglet(o)} ${o.nom}`, out: o.fixe }));
  };

  const resultat = annonces.map((a) => ({
    id: a.id,
    titre: a.titre,
    onglets: ongletsDe(a.id),
    candidats: trierParNom(
      lignes
        .filter((l) => l.annonce_id === a.id && l.figurants)
        .map((l) => ({
          candidatureId: l.id,
          figurantId: l.figurant_id,
          prenom: l.figurants!.prenom,
          nom: l.figurants!.nom,
          message: l.message,
          dejaDansRole: candidaturesDedans.has(l.id) || figurantsDedans.has(l.figurant_id),
          age: ageOnDate(l.date_naissance ?? l.figurants!.date_naissance),
          tailleCm: l.figurants!.taille_cm,
          poidsKg: l.figurants!.poids_kg,
          genre: l.figurants!.genre,
          ville: l.figurants!.ville,
          estComedien: l.figurants!.est_comedien,
          partenaire: parCandidature.get(l.id)?.nom ?? null,
          ongletId: l.onglet_id,
        })),
      (c) => c
    ),
  }));
  return { annonces: resultat };
}

// Ajoute au rôle les candidat·es choisi·es : même chemin que « Envoyer au casting » depuis la page Candidatures
// (la candidature d'origine est gardée sur l'entrée). Chaque candidature doit appartenir à une annonce du même projet.
export async function ajouterCandidaturesAuRole(
  roleId: string,
  candidatureIds: string[]
): Promise<{ error?: string; ok?: number; deja?: number; echecs?: number }> {
  const ids = Array.from(new Set(candidatureIds));
  if (ids.length === 0) return { error: "Aucune personne sélectionnée." };
  if (ids.length > 300) return { error: "Trop de personnes d'un coup (300 maximum) : fais-le en plusieurs fois." };

  const supabase = createAdminClient();
  const { data: role } = await supabase.from("casting_roles").select("projet_id, mode").eq("id", roleId).maybeSingle();
  if (!role) return { error: "Rôle introuvable." };
  const accessError = await checkProjetAccess(role.projet_id);
  if (accessError) return { error: accessError };

  const { data: cands } = await supabase
    .from("candidatures")
    .select("id, figurant_id, annonces(projet_id)")
    .in("id", ids)
    .returns<{ id: string; figurant_id: string; annonces: { projet_id: string } | null }[]>();
  const valides = (cands ?? []).filter((c) => c.annonces?.projet_id === role.projet_id);

  let ok = 0;
  let deja = 0;
  let echecs = ids.length - valides.length;
  for (const c of valides) {
    const res = await createCastingEntry(roleId, role.projet_id, c.figurant_id, role.mode as CastingMode, { candidatureId: c.id });
    if (res.error) echecs += 1;
    else if (res.created) ok += 1;
    else deja += 1;
  }
  revalidatePath("/casting");
  return { ok, deja, echecs };
}

// Photos (portrait) d'un lot de candidat·es, appelé seulement pour ceux qu'on affiche : jamais toute une annonce d'un
// coup (même principe que la page Candidatures). La photo envoyée pour l'annonce passe avant celle de la fiche.
export async function portraitsDeCandidatures(
  roleId: string,
  candidatureIds: string[]
): Promise<{ error?: string; portraits?: Record<string, string> }> {
  const ids = Array.from(new Set(candidatureIds)).slice(0, 60);
  if (ids.length === 0) return { portraits: {} };
  const supabase = createAdminClient();
  const { data: role } = await supabase.from("casting_roles").select("projet_id").eq("id", roleId).maybeSingle();
  if (!role) return { error: "Rôle introuvable." };
  const accessError = await checkProjetAccess(role.projet_id);
  if (accessError) return { error: accessError };

  const { data: cands } = await supabase
    .from("candidatures")
    .select("id, figurant_id, annonces(projet_id)")
    .in("id", ids)
    .returns<{ id: string; figurant_id: string; annonces: { projet_id: string } | null }[]>();
  const valides = (cands ?? []).filter((c) => c.annonces?.projet_id === role.projet_id);

  const [parCandidature, parFigurant] = await Promise.all([
    getPhotosParCandidature(valides.map((c) => c.id)),
    getPhotosByFigurantId(Array.from(new Set(valides.map((c) => c.figurant_id)))),
  ]);
  const portraits: Record<string, string> = {};
  for (const c of valides) {
    const url = (pickPortrait(parCandidature.get(c.id)) ?? pickPortrait(parFigurant.get(c.figurant_id)))?.url;
    if (url) portraits[c.id] = url;
  }
  return { portraits };
}

// Ordre des photos d'un profil dans un rôle (16/12/2026, vue globale) : la liste des ids dans l'ordre voulu. Appliqué
// sur la carte, dans l'aperçu et sur le lien réal (ordonnerPhotos).
export async function ordonnerPhotosCasting(entryId: string, photoIds: string[]): Promise<{ error?: string; success?: true }> {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuid.test(entryId)) return { error: "Profil introuvable." };
  const ids = [...new Set(photoIds)].filter((id) => uuid.test(id)).slice(0, 200);
  const supabase = createAdminClient();
  const { data: entry } = await supabase.from("casting_entries").select("projet_id").eq("id", entryId).maybeSingle();
  if (!entry) return { error: "Profil introuvable." };
  const accessError = await checkProjetAccess(entry.projet_id);
  if (accessError) return { error: accessError };
  const { error } = await supabase.from("casting_entries").update({ ordre_photos: ids }).eq("id", entryId);
  if (error) return { error: error.message };
  revalidatePath("/casting");
  return { success: true };
}
