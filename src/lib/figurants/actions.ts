"use server";

import { formulaireAvecAptitudes, lireAptitudes } from "@/lib/figurants/aptitudes";
import { supprimerFichierPhotoSiOrphelin } from "@/lib/figurants/photos-fichiers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { voitProfilsSensibles } from "@/lib/figurants/sensibles";
import { validateImageUpload } from "@/lib/media/validate-upload";
import { countFigurantPhotos, insertFigurantPhoto, MAX_PHOTOS_PAR_FIGURANT } from "./photos";
import { upsertAgent } from "@/lib/agents/upsert";
import { getCurrentProfile } from "@/lib/auth/session";
import { mettreALaCorbeille, oublierCorbeille } from "@/lib/corbeille/corbeille";
import { nomComplet } from "@/lib/noms";
import { comedienPoolIdFor, voitPartieRole } from "@/lib/figurants/comedien-privacy";
import { marquerComedienEquipe } from "@/lib/figurants/comedien-equipe";
import { envoyerInvitationCompte } from "@/lib/candidats/invitation";
import type { Civilite, Genre, PhotoType, Pronom } from "./types";

// All functions in this module are Server Actions and can be called without
// using the UI. Enforce authorization even when the caller forges an ID.
async function requireStaffFigurantAccess(figurantId?: string): Promise<string | null> {
  const actor = await getCurrentProfile();
  if (!actor) return "Non autorisé.";
  if (!figurantId) return null;

  const { data: person, error } = await (await createServerSupabaseClient()).from("figurants")
    .select("est_comedien, comedien_pool_id").eq("id", figurantId).maybeSingle();
  if (error || !person) return "Profil introuvable.";
  if (person.est_comedien && !actor.isOwner && person.comedien_pool_id !== comedienPoolIdFor(actor)) {
    return "Profil introuvable.";
  }
  return null;
}

function str(fd: FormData, key: string): string | null {
  const v = fd.get(key);
  if (typeof v !== "string" || v.trim() === "") return null;
  return v.trim();
}

function num(fd: FormData, key: string): number | null {
  const v = str(fd, key);
  if (v === null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function buildFigurantPayload(fd: FormData) {
  return {
    civilite: str(fd, "civilite") as Civilite | null,
    prenom: str(fd, "prenom") ?? "",
    nom: str(fd, "nom") ?? "",
    pronom: str(fd, "pronom") as Pronom | null,
    genre: str(fd, "genre") as Genre | null,
    email: str(fd, "email"),
    telephone: str(fd, "telephone"),
    ville: str(fd, "ville"),
    adresse: str(fd, "adresse"),
    code_postal: str(fd, "code_postal"),
    commune_naissance: str(fd, "commune_naissance"),
    date_naissance: str(fd, "date_naissance"),
    logement_france: str(fd, "logement_france"),
    taille_cm: num(fd, "taille_cm"),
    poids_kg: num(fd, "poids_kg"),
    pointure: num(fd, "pointure"),
    tour_poitrine_cm: num(fd, "tour_poitrine_cm"),
    tour_taille_cm: num(fd, "tour_taille_cm"),
    tour_hanches_cm: num(fd, "tour_hanches_cm"),
    tour_tete_cm: num(fd, "tour_tete_cm"),
    tour_cou_cm: num(fd, "tour_cou_cm"),
    jambes_ext_cm: num(fd, "jambes_ext_cm"),
    jambes_int_cm: num(fd, "jambes_int_cm"),
    carrure_cm: num(fd, "carrure_cm"),
    veste: str(fd, "veste"),
    pantalon: str(fd, "pantalon"),
    gant: str(fd, "gant"),
    couleur_yeux: str(fd, "couleur_yeux"),
    couleur_cheveux: str(fd, "couleur_cheveux"),
    email_myrole: (str(fd, "email_myrole") ?? "").toLowerCase() || null,
    compte_myrole: !!str(fd, "email_myrole"),
    tags: (str(fd, "tags") ?? "")
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean),
    notes_internes: str(fd, "notes_internes"),
    est_comedien: fd.get("est_comedien") === "on",
    agent_nom: str(fd, "agent_nom"),
    agent_email: str(fd, "agent_email"),
    agent_telephone: str(fd, "agent_telephone"),
    agent_agence: str(fd, "agent_agence"),
    tranche_age: str(fd, "tranche_age"),
    ...buildVehiculePayload(fd),
    ...(formulaireAvecAptitudes(fd) ? lireAptitudes(fd) : {}),
  };
}

function buildVehiculePayload(fd: FormData) {
  const aVehicule = str(fd, "a_vehicule");
  return {
    a_vehicule: aVehicule === null ? null : aVehicule === "oui",
    vehicule_voiture: fd.get("vehicule_voiture") === "on",
    vehicule_velo: fd.get("vehicule_velo") === "on",
    vehicule_moto: fd.get("vehicule_moto") === "on",
    vehicule_scooter: fd.get("vehicule_scooter") === "on",
    vehicule_marque: str(fd, "vehicule_marque"),
  };
}

// Minimum pour créer un profil à la main : identité, contact, adresse
// complète (obligatoire à la candidature comme à la création, pour ne
// jamais se retrouver avec un profil sans coordonnées exploitables) et un
// portrait — le reste (mensurations, véhicule) se complète plus tard.
//
// Un profil comédien·ne saute toute cette liste — seul le nom est
// obligatoire : souvent créé vite depuis un book/une fiche d'agence, avant
// même d'avoir ses coordonnées directes (l'agent fait l'intermédiaire).
function requireBaseFields(payload: ReturnType<typeof buildFigurantPayload>, sensible = false): string | null {
  if (!payload.prenom || !payload.nom) {
    return "Prénom et nom sont obligatoires.";
  }
  if (payload.est_comedien) return null;
  // Profil sensible : son contact n'est pas sur la fiche (voir sensibles.ts), il n'est donc pas exigé ici.
  if (!sensible && (!payload.email || !payload.telephone)) {
    return "Email et téléphone sont obligatoires.";
  }
  if ((!sensible && !payload.adresse) || !payload.code_postal || !payload.ville) {
    return "L'adresse de résidence complète (rue, code postal, ville) est obligatoire.";
  }
  if (!payload.commune_naissance) {
    return "La commune de naissance est obligatoire.";
  }
  if (!payload.genre || !payload.pronom) {
    return "Le genre et le pronom sont obligatoires.";
  }
  return null;
}

export async function createFigurant(_prevState: unknown, formData: FormData) {
  const accessError = await requireStaffFigurantAccess();
  if (accessError) return { error: accessError };
  const payload = buildFigurantPayload(formData);
  const fieldsError = requireBaseFields(payload);
  if (fieldsError) return { error: fieldsError };

  const portrait = formData.get("photo_portrait");
  const hasPortrait = portrait instanceof File && portrait.size > 0;
  if (!payload.est_comedien && !hasPortrait) {
    return { error: "Une photo portrait est obligatoire." };
  }
  // Reject invalid bytes *before* inserting the profile, so a failed
  // attachment cannot leave an unusable person row behind.
  if (hasPortrait) {
    const validated = await validateImageUpload(portrait);
    if (validated.error) return { error: validated.error };
  }

  const supabase = createAdminClient();
  // Rattache la fiche au pool comédien·nes de qui la crée (voir
  // comedien-privacy.ts) — sans effet sur les figurant·es, toujours
  // partagé·es.
  const comedienPoolId = payload.est_comedien ? comedienPoolIdFor(await getCurrentProfile()) : null;
  const { data, error } = await supabase
    .from("figurants")
    .insert({ ...payload, confirme: true, comedien_pool_id: comedienPoolId })
    .select("id")
    .single();

  if (error) {
    if (error.code === "23505") {
      return { error: "Un profil existe déjà avec cet email." };
    }
    return { error: error.message };
  }

  // Case « Fait aussi des rôles » cochée dès la création : le profil entre dans l'onglet Rôle de l'équipe.
  if (!payload.est_comedien && formData.get("aussi_comedien") === "on") {
    await marquerComedienEquipe(supabase, data.id, comedienPoolIdFor(await getCurrentProfile()));
  }

  if (hasPortrait) {
    const { error: photoError } = await insertFigurantPhoto(supabase, data.id, "portrait", portrait);
    if (photoError) {
      const { error: cleanupError } = await supabase.from("figurants").delete().eq("id", data.id);
      return { error: cleanupError
        ? `${photoError} Le profil a été créé, mais son nettoyage a échoué : ${cleanupError.message}`
        : photoError };
    }
  }

  if (payload.agent_nom) {
    const agentResult = await upsertAgent({
      nom: payload.agent_nom,
      agence: payload.agent_agence,
      email: payload.agent_email,
      telephone: payload.agent_telephone,
    });
    if (agentResult.error) {
      revalidatePath("/figurants");
      return { error: "La fiche a été créée, mais l'agent n'a pas pu être enregistré dans le répertoire. Les liens n'ont pas encore été enregistrés. Ouvre la fiche pour reprendre.", createdFigurantId: data.id };
    }
  }

  const liensError = await handleLiens(formData, data.id);
  if (liensError) {
    revalidatePath("/figurants");
    return { error: "La fiche a été créée, mais l’enregistrement des liens n’a pas pu être confirmé. Ouvre la fiche et vérifie les liens avant de réessayer.", createdFigurantId: data.id };
  }

  revalidatePath("/figurants");
  // ?cree=1 : la fiche propose tout de suite d'inviter la personne à créer son compte (Loïc, 22/12/2026).
  redirect(`/figurants/${data.id}?cree=1`);
}

async function saveFigurantUpdate(id: string, formData: FormData): Promise<{ error?: string }> {
  const accessError = await requireStaffFigurantAccess(id);
  if (accessError) return { error: accessError };
  const payload = buildFigurantPayload(formData);

  const supabase = createAdminClient();

  // Audit sécurité du 31/10/2026 : une fiche reliée à un compte candidat (acces_compte) est partagée entre équipes.
  // Son email sert d'identifiant de connexion (lien magique) : le changer depuis une autre équipe permettait de
  // prendre le compte ; la passer en comédien·ne la cachait des autres équipes et bloquait la connexion de la
  // personne. Ces deux champs ne se changent donc que par la personne elle-même (espace candidat) ou par le compte
  // propriétaire ; les autres champs restent modifiables comme avant.
  const { data: actuel, error: actuelError } = await supabase.from("figurants").select("email, est_comedien, acces_compte, sensible, equipes_comedien, agent_nom, agent_email, agent_telephone, agent_agence").eq("id", id).maybeSingle();
  if (actuelError || !actuel) return { error: "Impossible de vérifier cette fiche. Réessaie." };
  const fieldsError = requireBaseFields(payload, actuel.sensible === true);
  if (fieldsError) return { error: fieldsError };
  // Profil sensible : le contact saisi par un compte désigné va dans la table réservée (la fiche, elle, reste sans
  // contact : la base le vide). Les champs fermés des autres comptes n'arrivent pas ici, rien n'est touché.
  if (actuel.sensible && formData.has("email") && (await voitProfilsSensibles())) {
    const { error: coffreError } = await (await createServerSupabaseClient()).from("figurant_contacts_reserves").upsert({
      figurant_id: id,
      email: payload.email,
      telephone: payload.telephone,
      adresse: payload.adresse,
      email_myrole: payload.email_myrole,
      updated_at: new Date().toISOString(),
      updated_by: (await getCurrentProfile())?.id ?? null,
    });
    if (coffreError) return { error: "Le contact réservé n'a pas pu être enregistré. Rien n'a été changé." };
  }
  const actor = await getCurrentProfile();
  // L'agent n'est dans le formulaire que pour une fiche comédien·ne ou « Fait aussi des rôles », la tranche d'âge
  // que pour une fiche comédien·ne. Absents, on n'y touche pas : sinon modifier la fiche d'un profil avec compte
  // effaçait l'agent noté par l'équipe qui l'a casté. Même chose quand l'agent existe mais est caché à cette équipe
  // (une autre équipe l'a casté) : ses champs arrivent vides, ils n'écrasent jamais un agent qu'elle ne voit pas.
  const sansAgent = payload as Partial<typeof payload>;
  const agentCache =
    !voitPartieRole(actuel, actor) &&
    [actuel.agent_nom, actuel.agent_email, actuel.agent_telephone, actuel.agent_agence].some((v) => (v ?? "").trim() !== "");
  if (!formData.has("agent_nom") || agentCache) {
    delete sansAgent.agent_nom;
    delete sansAgent.agent_email;
    delete sansAgent.agent_telephone;
    delete sansAgent.agent_agence;
  }
  if (!formData.has("tranche_age")) delete sansAgent.tranche_age;
  if (actuel.acces_compte && !actor?.isOwner) {
    const emailActuel = (actuel.email ?? "").trim().toLowerCase();
    if ((payload.email ?? "").trim().toLowerCase() !== emailActuel) {
      return { error: "Cette personne a un compte candidat : son email ne peut être changé que par elle, depuis son espace." };
    }
    if (payload.est_comedien !== actuel.est_comedien) {
      return { error: "Cette personne a un compte candidat : sa fiche ne peut pas être basculée en comédien·ne." };
    }
  }

  // Ne rattache au pool comédien·nes que si la fiche n'en a pas déjà un —
  // ne change jamais le pool d'une fiche existante en la modifiant (sinon
  // rééditer la fiche d'un·e comédien·ne géré ailleurs la ferait basculer
  // dans le pool de qui édite).
  let comedienPoolId: string | undefined;
  if (payload.est_comedien) {
    const { data: existing, error: existingError } = await supabase.from("figurants").select("comedien_pool_id").eq("id", id).maybeSingle();
    if (existingError || !existing) return { error: "Impossible de vérifier le rattachement de cette fiche. Réessaie." };
    if (!existing.comedien_pool_id) {
      comedienPoolId = comedienPoolIdFor(await getCurrentProfile()) ?? undefined;
    }
  }

  const { error } = await supabase
    .from("figurants")
    .update(comedienPoolId ? { ...payload, comedien_pool_id: comedienPoolId } : payload)
    .eq("id", id);

  if (error) {
    if (error.code === "23505") {
      return { error: "Un profil existe déjà avec cet email." };
    }
    return { error: error.message };
  }

  if (payload.agent_nom) {
    const agentResult = await upsertAgent({
      nom: payload.agent_nom,
      agence: payload.agent_agence,
      email: payload.agent_email,
      telephone: payload.agent_telephone,
    });
    if (agentResult.error) {
      revalidatePath("/figurants");
      revalidatePath(`/figurants/${id}`);
      return { error: "La fiche a été enregistrée, mais le répertoire des agents n'a pas pu être mis à jour. Les liens n'ont pas encore été enregistrés. Réessaie l'enregistrement." };
    }
  }

  // Case « Figurant·e et aussi comédien·ne » : la fiche entre dans (ou sort de) l'onglet Comédien·nes de l'équipe de qui modifie.
  if (!payload.est_comedien && formData.get("aussi_comedien_present") === "1") {
    await marquerComedienEquipe(supabase, id, comedienPoolIdFor(actor), formData.get("aussi_comedien") === "on");
  }

  const liensError = await handleLiens(formData, id);
  if (liensError) {
    revalidatePath("/figurants");
    revalidatePath(`/figurants/${id}`);
    return { error: "La fiche a été enregistrée, mais l’enregistrement des liens n’a pas pu être confirmé. Vérifie les liens avant de réessayer." };
  }

  revalidatePath("/figurants");
  revalidatePath(`/figurants/${id}`);
  return {};
}

export async function updateFigurant(
  id: string,
  _prevState: unknown,
  formData: FormData
) {
  const result = await saveFigurantUpdate(id, formData);
  if (result.error) return result;
  redirect(`/figurants/${id}`);
}

// Même sauvegarde que updateFigurant, mais sans redirection — pour éditer
// la fiche depuis une fenêtre sur place (ex. carte casting) sans quitter la
// page en cours.
export async function updateFigurantInline(
  id: string,
  _prevState: unknown,
  formData: FormData
): Promise<{ error?: string }> {
  return saveFigurantUpdate(id, formData);
}

// Édition rapide de l'agent depuis n'importe où (ex. la carte casting) —
// sans repasser par le grand formulaire /modifier. L'agent est rattaché à
// la fiche, pas à une entrée de casting précise : le modifier ici le met à
// jour partout où ce profil apparaît.
export async function updateFigurantAgent(
  figurantId: string,
  formData: FormData
): Promise<{ error?: string; success?: true }> {
  const accessError = await requireStaffFigurantAccess(figurantId);
  if (accessError) return { error: accessError };
  const agentNom = str(formData, "agent_nom");
  const agentAgence = str(formData, "agent_agence");
  const agentEmail = str(formData, "agent_email");
  const agentTelephone = str(formData, "agent_telephone");

  const supabase = createAdminClient();
  // Castée dans un rôle par une autre équipe : son agent ne s'affiche pas ici, il ne se change donc pas non plus.
  const { data: fiche } = await supabase.from("figurants").select("est_comedien, equipes_comedien").eq("id", figurantId).maybeSingle();
  if (!fiche || !voitPartieRole(fiche, await getCurrentProfile())) return { error: "L'agent de ce profil est géré par une autre équipe." };
  const { error } = await supabase
    .from("figurants")
    .update({
      agent_nom: agentNom,
      agent_email: agentEmail,
      agent_telephone: agentTelephone,
      agent_agence: agentAgence,
    })
    .eq("id", figurantId);
  if (error) return { error: error.message };

  if (agentNom) {
    const agentResult = await upsertAgent({ nom: agentNom, agence: agentAgence, email: agentEmail, telephone: agentTelephone });
    if (agentResult.error) {
      revalidatePath(`/figurants/${figurantId}`);
      revalidatePath("/casting");
      return { error: "Les coordonnées ont été enregistrées sur la fiche, mais le répertoire des agents n'a pas pu être mis à jour. Réessaie pour terminer." };
    }
  }

  revalidatePath("/figurants");
  revalidatePath(`/figurants/${figurantId}`);
  revalidatePath("/casting");
  return { success: true };
}

// A figurant can be shared by multiple teams: global deletion is restricted
// to the owner and only allowed for an unused, empty profile. To delete
// personal data while keeping production history, use the RGPD flow.
async function deleteUnusedFigurantSecurely(id: string): Promise<{ error?: string; success?: true }> {
  const actor = await getCurrentProfile();
  if (!actor?.isOwner) return { error: "Seul le compte propriétaire peut supprimer définitivement un profil." };

  // The RPC holds a row lock, scans every FK registered in PostgreSQL and
  // aborts the entire transaction before deletion if ANY linked row exists.
  // Never call createAdminClient() here: the RPC verifies auth.uid() itself.
  // Corbeille de 30 jours (29/12/2026) : la fiche est copiée avant la suppression (elle n'est supprimable que si
  // rien n'y est lié : la copie tient donc dans sa seule ligne). Visible et restaurable par le compte propriétaire.
  const admin = createAdminClient();
  const { data: fiche } = await admin.from("figurants").select("prenom, nom, est_comedien").eq("id", id).maybeSingle<{ prenom: string; nom: string; est_comedien: boolean }>();
  const copie = fiche
    ? await mettreALaCorbeille(admin, {
        genre: "fiche",
        projetId: null,
        table: "figurants",
        ids: [id],
        titre: nomComplet(fiche).trim() || "Fiche sans nom",
        detail: fiche.est_comedien ? "Fiche Rôle & casting" : "Fiche de la Base Profils",
        auteurId: actor.id,
      })
    : {};
  if (copie.error) return { error: `${copie.error} Rien n'a été supprimé.` };

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.rpc("delete_unused_figurant", { p_id: id });
  if (error) {
    await oublierCorbeille(admin, copie.id);
    return { error: "Suppression refusée. Profil introuvable, lié à des données métier ou accès non autorisé. " + error.message };
  }
  revalidatePath("/figurants");
  return { success: true };
}

export async function deleteFigurant(id: string, formData: FormData) {
  if (formData.get("confirmation") !== "SUPPRIMER") return { error: "Confirmation obligatoire : saisis SUPPRIMER." };
  const result = await deleteUnusedFigurantSecurely(id);
  if (result.error) return result;
  redirect("/figurants");
}

export async function supprimerFigurantDoublon(figurantId: string, confirmation: string) {
  if (confirmation !== "SUPPRIMER") return { error: "Confirmation obligatoire." };
  return deleteUnusedFigurantSecurely(figurantId);
}

// Une photo à la fois : un lot de plusieurs photos de téléphone dans une
// seule requête peut dépasser ce que le parseur multipart de Next.js/Node
// encaisse ("Failed to parse body as FormData"), même sous la limite de
// taille configurée. Un fichier par appel reste largement sous ce seuil.
export async function uploadFigurantPhoto(figurantId: string, _prevState: unknown, formData: FormData) {
  const accessError = await requireStaffFigurantAccess(figurantId);
  if (accessError) return { error: accessError };
  const file = formData.get("photo");
  const type = str(formData, "type") as PhotoType | null;

  if (!(file instanceof File) || file.size === 0) {
    return { error: "Choisis une photo." };
  }
  if (!type) {
    return { error: "Type de photo manquant." };
  }

  const supabase = createAdminClient();
  const existing = await countFigurantPhotos(supabase, figurantId);
  if (existing === null) return { error: "Impossible de vérifier le nombre de photos. Réessaie." };
  if (existing >= MAX_PHOTOS_PAR_FIGURANT) {
    return { error: `Maximum ${MAX_PHOTOS_PAR_FIGURANT} photos par profil.` };
  }

  const priseLe = type === "selfie" ? str(formData, "prise_le") : null;
  const result = await insertFigurantPhoto(supabase, figurantId, type, file, { priseLe });
  if (result.error) return { error: result.error };

  revalidatePath(`/figurants/${figurantId}`);
  return { success: true as const };
}

async function handleLiens(formData: FormData, figurantId: string) {
  const labels = formData.getAll("lien_label");
  const urls = formData.getAll("lien_url");
  if (labels.length === 0) return;

  const supabase = createAdminClient();
  const rows = labels
    .map((label, i) => ({
      figurant_id: figurantId,
      label: String(label ?? "").trim(),
      url: String(urls[i] ?? "").trim(),
    }))
    .filter((r) => r.label && r.url);

  if (rows.length > 0) {
    const { data: existing, count, error: readError } = await supabase.from("figurant_liens")
      .select("label, url", { count: "exact" }).eq("figurant_id", figurantId);
    if (readError || !existing || count !== existing.length) return readError ?? new Error("Lecture incomplète des liens");
    const seen = new Set(existing.map((link) => JSON.stringify([link.label, link.url])));
    const missing = rows.filter((row) => {
      const key = JSON.stringify([row.label, row.url]);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    if (missing.length > 0) {
      const { error } = await supabase.from("figurant_liens").insert(missing);
      if (error) return error;
    }
  }
}

export async function deletePhoto(photoId: string, figurantId: string) {
  const accessError = await requireStaffFigurantAccess(figurantId);
  if (accessError) return { error: accessError };
  const supabase = createAdminClient();
  const { data: photo, error: readError } = await supabase
    .from("figurant_photos")
    .select("storage_path")
    .eq("id", photoId)
    .eq("figurant_id", figurantId)
    .maybeSingle();
  if (readError || !photo) return { error: "Photo introuvable." };

  const { error } = await supabase.from("figurant_photos").delete()
    .eq("id", photoId).eq("figurant_id", figurantId);
  if (error) return { error: error.message };
  // Une photo reprise sur un profil de casting partage son fichier : on ne l'efface que s'il est orphelin.
  await supprimerFichierPhotoSiOrphelin(supabase, photo.storage_path);
  revalidatePath(`/figurants/${figurantId}`);
  return { success: true as const };
}

export async function deleteLien(lienId: string, figurantId: string) {
  const accessError = await requireStaffFigurantAccess(figurantId);
  if (accessError) return { error: accessError };
  const supabase = createAdminClient();
  const { error } = await supabase.from("figurant_liens").delete()
    .eq("id", lienId).eq("figurant_id", figurantId);
  if (error) return { error: error.message };
  revalidatePath(`/figurants/${figurantId}`);
  return { success: true as const };
}

// BUG-12 : la fusion s'exécute dans une SEULE transaction PostgreSQL.
// Une contrainte d'unicité (deux candidatures pour la même annonce, comptes
 // déjà actifs, etc.) fait échouer l'ensemble sans transfert partiel.
export async function mergeFigurants(keepId: string, mergeId: string) {
  if (!keepId || !mergeId || keepId === mergeId) {
    return { error: "Choisis deux profils différents." };
  }
  const actor = await getCurrentProfile();
  if (!actor?.isOwner) return { error: "Fusion réservée au compte propriétaire." };

  // The database function checks auth.uid() / owner again. Avoid using the
  // service-role client here, which bypasses the request identity.
  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.rpc("merge_figurants_atomique", {
    p_keep_id: keepId,
    p_merge_id: mergeId,
  });
  if (error) {
    if (error.code === "23505") {
      return { error: "Fusion impossible : des données sont en conflit (candidatures, compte ou autres). Les deux profils sont conservés, sans perte d'historique." };
    }
    return { error: "Fusion non effectuée. Aucun transfert partiel : " + error.message };
  }

  revalidatePath("/figurants");
  revalidatePath("/candidatures");
  revalidatePath(`/figurants/${keepId}`);
  return { success: true as const };
}

// Fiche créée à la main : mail « Crée ton compte » (adresse de support du site) pour que la personne complète
// elle-même sa fiche — mensurations, photos, disponibilités (Loïc, 22/12/2026). Pas pour les fiches « Rôle ».
export async function inviterACreerSonCompte(figurantId: string): Promise<{ error?: string; message?: string }> {
  const accessError = await requireStaffFigurantAccess(figurantId);
  if (accessError) return { error: accessError };
  const { data: fiche } = await createAdminClient()
    .from("figurants")
    .select("email, est_comedien")
    .eq("id", figurantId)
    .maybeSingle();
  if (!fiche) return { error: "Profil introuvable." };
  if (fiche.est_comedien) return { error: "Les fiches « Rôle » passent par leur agent : pas d'invitation à créer un compte." };
  const res = await envoyerInvitationCompte(figurantId, null, null, {
    intro: "Notre équipe de casting a créé votre fiche dans sa base de profils. Créez votre compte pour la compléter vous-même.",
  });
  if (res === "pas_email") return { error: "Pas d'email sur la fiche : ajoute-le dans Modifier pour pouvoir l'inviter." };
  if (res === "compte_existant") return { message: "Cette personne a déjà créé son compte : elle se connecte seule." };
  if (res === "deja_envoyee") return { message: "Invitation déjà envoyée il y a moins de 10 minutes." };
  if (typeof res === "object") return res.emailEnvoye ? { message: "Invitation envoyée.", error: res.erreur } : { error: res.erreur };
  revalidatePath(`/figurants/${figurantId}`);
  return { message: `Invitation envoyée à ${fiche.email} (lien valable 30 jours).` };
}
