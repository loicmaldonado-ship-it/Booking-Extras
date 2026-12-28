"use server";

import { formulaireAvecAptitudes, fusionnerAptitudes, lireAptitudes } from "@/lib/figurants/aptitudes";
import { lireDisposAnnonce } from "@/lib/candidatures/dispos-annonce";
import { consumePublicSignupAttempt, MESSAGE_LIMITE_PUBLIQUE } from "@/lib/candidats/rate-limit";
import { alerteDistancePourFigurant } from "@/lib/geo/alerte-candidature";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { readGuardians } from "@/lib/minors/model";
import { saveGuardiansFromForm } from "@/lib/minors/data";
import { computeAge } from "@/lib/documents/fields";
import { recordFigurantMessage } from "@/lib/candidats/messaging";
import { createFigurantSession, getCurrentFigurant } from "@/lib/candidats/session";
import { definirMotDePasse } from "@/lib/candidats/mot-de-passe";
import { nomComplet } from "@/lib/noms";
import { envoyerInvitationCompte, invitationPourFicheSansCompte, prevenirPartenaireInscrit } from "@/lib/candidats/invitation";
import { ficheDuPartenaire, lirePartenaire, photosDuPartenaire, type PartenaireSaisi } from "./partenaire";
import { emailMasque, MOT_DE_PASSE_MIN } from "@/lib/candidats/profil";
import { LIEN_BANDE_DEMO } from "@/lib/figurants/types";
import { upsertFigurantLienByLabel } from "@/lib/figurants/liens";
import { insertFigurantPhoto } from "@/lib/figurants/photos";
import { validateImageUpload } from "@/lib/media/validate-upload";
import { createNotification } from "@/lib/notifications/create";
import { checkProjetAccess } from "@/lib/auth/session";
import { getPhotosByFigurantId, getPhotosParCandidature } from "@/lib/documents/data";
import { validateCandidatureChoices } from "./validation";
import { validateCandidatureBulkIds } from "./bulk-guard";
import { getOngletsForAnnonce, getTournagesConfirmesCount } from "./onglets";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { getAnnonceDates } from "@/lib/annonces/data";
import type { JourCandidature } from "@/components/candidatures/jour-chips";
import type { BookingStatut } from "@/lib/bookings/types";
import { appliquerMessagesOut, lireOngletsAvant } from "./out";
import type { Cachet, TriCandidature } from "./types";
// Échappement local (même règle que @/lib/texte/motif) : les tests de ce module chargent ses imports un par un.
const echapperMotif = (valeur: string) => valeur.replace(/[\\%_]/g, "\\$&");

// candidatures n'a pas de projet_id direct — il vit sur son annonce.
async function checkCandidatureAccess(candidatureId: string): Promise<string | null> {
  const supabase = createAdminClient();
  const { data: candidature } = await supabase
    .from("candidatures")
    .select("annonce_id")
    .eq("id", candidatureId)
    .maybeSingle();
  if (!candidature) return "Élément introuvable.";
  const { data: annonce } = await supabase
    .from("annonces")
    .select("projet_id")
    .eq("id", candidature.annonce_id)
    .maybeSingle();
  if (!annonce) return "Annonce introuvable.";
  return checkProjetAccess(annonce.projet_id);
}

export async function recordCandidatureMessage(
  figurantId: string,
  corps: string,
  email?: string | null,
  subject?: string,
  projetId?: string | null
) {
  // The action is callable directly from the web, not only from staff UI.
  if (!projetId) return { error: "Projet requis pour envoyer un message." };
  const denied = await checkProjetAccess(projetId);
  if (denied) return { error: denied };
  const supabase = createAdminClient();
  // Neither the recipient address nor their candidate ID may be freely
  // replaced by a direct Server Action caller.
  const { data: candidature } = await supabase
    .from("candidatures")
    .select("id, annonces!inner(projet_id)")
    .eq("figurant_id", figurantId)
    .eq("annonces.projet_id", projetId)
    .limit(1)
    .maybeSingle();
  if (!candidature) return { error: "Candidature introuvable pour ce projet." };
  const { data: recipient } = await supabase
    .from("figurants")
    .select("email")
    .eq("id", figurantId)
    .maybeSingle();
  if (!recipient?.email || (email && recipient.email.toLowerCase() !== email.toLowerCase())) {
    return { error: "Adresse du destinataire invalide." };
  }
  return recordFigurantMessage({ figurantId, corps, categorie: "libre", email: recipient.email, subject, projetId });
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

export async function postulerAnnonce(
  publicToken: string,
  _prevState: unknown,
  formData: FormData
): Promise<{ error?: string; success?: boolean; compteExistant?: boolean; compteCree?: boolean; invitationEnvoyee?: boolean }> {
  // Compte obligatoire pour postuler : soit la personne est connectée, soit
  // elle crée son compte (mot de passe) en validant sa candidature.
  const session = await getCurrentFigurant();
  const prenom = str(formData, "prenom");
  const nom = str(formData, "nom");
  const email = str(formData, "email");
  const telephone = str(formData, "telephone");
  const ville = str(formData, "ville");
  const adresse = str(formData, "adresse");
  const codePostal = str(formData, "code_postal");
  const communeNaissance = str(formData, "commune_naissance");
  const dateNaissance = str(formData, "date_naissance");
  const genre = str(formData, "genre");
  const pronom = str(formData, "pronom");
  const message = str(formData, "message");
  const lienBandeDemo = str(formData, "lien_bande_demo");
  const tailleCm = num(formData, "taille_cm");
  const poidsKg = num(formData, "poids_kg");
  const pointure = num(formData, "pointure");
  const veste = str(formData, "veste");
  const pantalon = str(formData, "pantalon");
  const temporaire = formData.get("temporaire") === "on";
  const aVehiculeRaw = str(formData, "a_vehicule");
  const vehiculeMarque = str(formData, "vehicule_marque");
  const vehiculeVoiture = formData.get("vehicule_voiture") === "on";
  const vehiculeVelo = formData.get("vehicule_velo") === "on";
  const vehiculeMoto = formData.get("vehicule_moto") === "on";
  const vehiculeScooter = formData.get("vehicule_scooter") === "on";
  const sansAgent = formData.get("sans_agent") === "on";
  const agentNom = str(formData, "agent_nom");
  const agentEmail = str(formData, "agent_email");
  const agentTelephone = str(formData, "agent_telephone");
  const agentAgence = str(formData, "agent_agence");
  const sansMyrole = formData.get("sans_myrole") === "on";
  const emailMyrole = (str(formData, "email_myrole") ?? "").toLowerCase() || null;

  if (!prenom || !nom || !email || !telephone || !ville) {
    return { error: "Tous les champs de contact sont obligatoires." };
  }
  if (!adresse || !codePostal) {
    return { error: "L'adresse de résidence complète (rue et code postal) est obligatoire." };
  }
  if (!dateNaissance) {
    return { error: "La date de naissance est obligatoire." };
  }
  if (!communeNaissance) {
    return { error: "La commune de naissance est obligatoire." };
  }
  if (!genre || !pronom) {
    return { error: "Le genre et le pronom sont obligatoires." };
  }
  if (!message) {
    return { error: "Le message est obligatoire." };
  }
  if (!tailleCm || !poidsKg || !pointure) {
    return { error: "Les mensurations (taille, poids, pointure) sont obligatoires." };
  }
  if (pointure < 15 || pointure > 60) {
    return { error: "La pointure doit être comprise entre 15 et 60." };
  }
  if (!veste || !pantalon) {
    return { error: "Les tailles de veste et de pantalon sont obligatoires." };
  }
  // Chaque photo obligatoire : un nouveau fichier, ou une photo déjà sur le
  // compte (« Mes photos », vérifiée plus bas).
  const photoFournie = (nom: string) => {
    const f = formData.get(nom);
    return (f instanceof File && f.size > 0) || !!str(formData, `${nom}__existante`);
  };
  if (!photoFournie("photo_portrait") || !photoFournie("photo_pied") || !photoFournie("photo_selfie")) {
    return { error: "Les 3 photos (portrait, pied, selfie) sont obligatoires." };
  }
  const champsPhotos = ["photo_portrait", "photo_pied", "photo_selfie", "photo_vehicule", "photo_extra"];
  for (const champ of champsPhotos) {
    if (!session && formData.getAll(`${champ}__existante`).some((v) => typeof v === "string" && v.trim())) {
      return { error: "Connecte-toi pour utiliser les photos de ton compte." };
    }
    for (const fichier of formData.getAll(champ)) {
      if (fichier instanceof File && fichier.size > 0) {
        const validation = await validateImageUpload(fichier);
        if (validation.error) return { error: validation.error };
      }
    }
  }
  if (!str(formData, "selfie_date")) {
    return { error: "La date du selfie est obligatoire." };
  }

  if (session) {
    const { data: ownProfile, error: ownError } = await createAdminClient().from("figurants").select("date_naissance").eq("id", session.id).single();
    if (ownError || !ownProfile) return { error: "Profil indisponible. Réessaie plus tard." };
    if (ownProfile.date_naissance !== dateNaissance) return { error: "Modifie d’abord ta date de naissance depuis ta fiche dans ton compte." };
  }
  const age = computeAge(dateNaissance);
  if (age === null || age < 0 || age > 120) {
    return { error: "Date de naissance invalide." };
  }

  const guardians = readGuardians(formData, dateNaissance, session?.email ?? email);
  if ("error" in guardians) return guardians;
  const motDePasse = String(formData.get("password") ?? "");
  if (!session) {
    if (motDePasse.length < MOT_DE_PASSE_MIN) {
      return {
        error:
          `Crée ton mot de passe (au moins ${MOT_DE_PASSE_MIN} caractères), tout en bas du formulaire, pour valider ta candidature. ` +
          "Si tu as déjà postulé ou été booké·e chez nous, tu peux aussi te connecter par lien email : tes infos seront déjà remplies.",
        compteExistant: true,
      };
    }
    if (motDePasse !== String(formData.get("password_confirmation") ?? "")) {
      return { error: "Les deux mots de passe ne sont pas identiques." };
    }
  }
  // Sans session, la candidature crée un compte : limite de débit (pas pour un·e candidat·e déjà connecté·e).
  if (!session && !(await consumePublicSignupAttempt(email))) return { error: MESSAGE_LIMITE_PUBLIQUE };

  const supabase = createAdminClient();

  const { data: annonce, error: annonceError } = await supabase
    .from("annonces")
    .select("id, titre, projet_id, statut, en_ligne, ouverte_mineurs, limite_candidatures, bande_demo_obligatoire, myrole_obligatoire, demande_vehicule, types_cachet, dispos_par_calendrier")
    .eq("public_token", publicToken)
    .single();

  if (annonceError || !annonce) {
    return { error: "Cette annonce n'existe plus." };
  }
  if (annonce.statut !== "ouverte") {
    return { error: "Cette annonce n'accepte plus de candidatures." };
  }
  // Masquée : l'équipe la prépare encore (le lien ne montre qu'un aperçu, sans candidature possible).
  if (annonce.en_ligne === false) {
    return { error: "Cette annonce n'est pas encore en ligne." };
  }
  if (age < 16 && !annonce.ouverte_mineurs) {
    return { error: "Cette annonce n'est pas ouverte aux candidats de moins de 16 ans." };
  }
  if (annonce.bande_demo_obligatoire && !lienBandeDemo) {
    return { error: "Le lien de la bande démo est obligatoire pour cette annonce." };
  }
  // Véhicule : seulement si l'annonce le demande (10/12/2026). Sinon la question n'est pas posée, et ce que la fiche
  // contient déjà (véhicule, marque, photo) n'est pas touché.
  const demandeVehicule = annonce.demande_vehicule === true;
  if (demandeVehicule && aVehiculeRaw !== "oui" && aVehiculeRaw !== "non") {
    return { error: "Merci d'indiquer si tu as un véhicule." };
  }
  const aVehicule = aVehiculeRaw === "oui";
  if (demandeVehicule && aVehicule) {
    if (!vehiculeVoiture && !vehiculeVelo && !vehiculeMoto && !vehiculeScooter) {
      return { error: "Merci de préciser le type de véhicule (voiture, vélo, moto ou scooter)." };
    }
    if (!vehiculeMarque) {
      return { error: "La marque du véhicule est obligatoire." };
    }
  }
  const showAgent = (annonce.types_cachet as string[]).includes("Rôle");
  // Mail du compte Myrole : proposé aux annonces figurant·es / silhouettes, obligatoire seulement si l'annonce le demande
  // (ou « pas d'adresse dans Myrole »).
  const myroleObligatoire = !!annonce.myrole_obligatoire;
  const demandeMyrole =
    myroleObligatoire || (annonce.types_cachet as string[]).some((t) => ["Figurant", "Silhouette", "Silhouette parlante"].includes(t));
  if (myroleObligatoire && !sansMyrole && !emailMyrole) {
    return { error: "Merci de renseigner le mail utilisé dans Myrole, ou de cocher « Je n'ai pas d'adresse dans Myrole »." };
  }
  if (emailMyrole && !sansMyrole && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailMyrole) || emailMyrole.length > 254)) {
    return { error: "Le mail utilisé dans Myrole n'est pas valide." };
  }
  if (showAgent && !sansAgent && !agentNom) {
    return { error: "Merci de renseigner ton agent ou de cocher « Je n'ai pas d'agent »." };
  }
  if (annonce.limite_candidatures !== null) {
    const { count, error: countError } = await supabase
      .from("candidatures")
      .select("id", { count: "exact", head: true })
      .eq("annonce_id", annonce.id);
    // Une panne de lecture ne doit pas autoriser une candidature au-delà de la limite.
    if (countError || count === null) return { error: "Nombre de candidatures indisponible. Réessaie plus tard." };
    if (count >= annonce.limite_candidatures) {
      return { error: "Cette annonce a atteint son nombre maximum de candidatures." };
    }
  }

  const [questionsResult, datesResult, profilsResult] = await Promise.all([
    supabase.from("annonce_questions").select("id, avec_precision, ouverte").eq("annonce_id", annonce.id),
    supabase.from("annonce_dates").select("id").eq("annonce_id", annonce.id),
    supabase.from("annonce_profils").select("id, a_deux").eq("annonce_id", annonce.id),
  ]);
  // Une lecture incomplète rendrait les questions/dates obligatoires invisibles.
  if (questionsResult.error || datesResult.error || !questionsResult.data || !datesResult.data || profilsResult.error) {
    return { error: "Formulaire momentanément indisponible. Réessaie plus tard." };
  }
  // Profils recherchés (« Couple », « Agent de sécurité »…) : au moins un, s'il y en a. Un profil à deux fait saisir le
  // ou la partenaire (sa propre fiche, voir ./partenaire).
  const profilsAnnonce = (profilsResult.data ?? []) as { id: string; a_deux: boolean }[];
  const profilsChoisis = Array.from(
    new Set(formData.getAll("profil").filter((v): v is string => typeof v === "string" && v.length > 0))
  );
  if (profilsAnnonce.length > 0 && profilsChoisis.length === 0) {
    return { error: "Coche le ou les profils pour lesquels tu postules." };
  }
  if (profilsChoisis.some((id) => !profilsAnnonce.some((p) => p.id === id))) {
    return { error: "Ce profil n'est plus proposé dans l'annonce. Actualise la page." };
  }
  let partenaire: PartenaireSaisi | null = null;
  if (profilsAnnonce.some((p) => p.a_deux && profilsChoisis.includes(p.id))) {
    const lu = await lirePartenaire(formData, session?.email ?? email);
    if ("error" in lu) return { error: lu.error };
    partenaire = lu.partenaire;
  }
  const questions = questionsResult.data;
  const annonceDates = datesResult.data;
  // Le nouveau calendrier encode les jours d'indisponibilité.
  // Conserver le validateur elea après normalisation des réponses.
  const validatedForm = new FormData();
  for (const [key, value] of formData.entries()) validatedForm.append(key, value);
  if (annonce.dispos_par_calendrier) {
    const allowedIds = new Set(annonceDates.map((d) => d.id));
    const indispos = (str(formData, "indispos") ?? "").split(",").filter(Boolean);
    if (indispos.some((id) => !allowedIds.has(id))) return { error: "Date de disponibilité invalide." };
    const indisponibles = new Set(indispos);
    for (const date of annonceDates) validatedForm.set(`date_${date.id}`, indisponibles.has(date.id) ? "non" : "oui");
  }
  const choix = validateCandidatureChoices(validatedForm, questions, annonceDates);
  if (!choix.ok) return { error: choix.error };

  const champsProfil = {
    ville,
    adresse,
    code_postal: codePostal,
    commune_naissance: communeNaissance,
    genre,
    pronom,
    taille_cm: tailleCm,
    poids_kg: poidsKg,
    pointure,
    veste,
    pantalon,
    ...(demandeVehicule
      ? {
          a_vehicule: aVehicule,
          vehicule_voiture: vehiculeVoiture,
          vehicule_velo: vehiculeVelo,
          vehicule_moto: vehiculeMoto,
          vehicule_scooter: vehiculeScooter,
          vehicule_marque: vehiculeMarque,
        }
      : {}),
    // Facultatif et laissé vide : on ne touche pas à ce que la fiche contient déjà.
    ...(demandeMyrole && sansMyrole ? { email_myrole: null, compte_myrole: false } : {}),
    ...(demandeMyrole && !sansMyrole && emailMyrole ? { email_myrole: emailMyrole, compte_myrole: true } : {}),
    ...(showAgent && !sansAgent
      ? { agent_nom: agentNom, agent_email: agentEmail, agent_telephone: agentTelephone, agent_agence: agentAgence }
      : {}),
  };

  let figurantId: string;
  let compteCree = false;
  if (session) {
    // Connecté·e : la candidature va sur son compte, quel que soit l'email
    // tapé ; la fiche est mise à jour avec ce qui vient d'être confirmé.
    figurantId = session.id;
    // Langues, sports, aptitudes : ajoutées à celles de la fiche (jamais retirées depuis une candidature ; on les
    // retire depuis son espace).
    let aptitudesFusionnees = {};
    if (formulaireAvecAptitudes(formData)) {
      const { data: actuelles } = await supabase.from("figurants").select("langues, sports, aptitudes").eq("id", figurantId).maybeSingle();
      aptitudesFusionnees = fusionnerAptitudes(actuelles, lireAptitudes(formData));
    }
    const { error: profilError } = await supabase.from("figurants").update({ ...champsProfil, ...aptitudesFusionnees }).eq("id", figurantId);
    if (profilError) return { error: "Impossible d'actualiser ton profil. Réessaie plus tard." };
  } else {
    // Pas connecté·e : un email déjà connu (ou même nom + même téléphone) ne
    // se rattache jamais sans connexion — sinon n'importe qui pourrait
    // postuler, modifier la fiche et entrer dans l'espace d'un·e autre.
    // Fiches comédien·nes exclues (privées à leur pool, comedien-privacy.ts).
    const { data: memeEmail, error: emailError } = await supabase
      .from("figurants")
      .select("id")
      .ilike("email", echapperMotif(email))
      .eq("est_comedien", false)
      .maybeSingle();
    if (emailError) return { error: "Impossible de vérifier ton compte pour le moment. Réessaie." };
    if (memeEmail) {
      const invitation = await invitationPourFicheSansCompte(memeEmail.id, annonce.projet_id, `/postuler/${publicToken}`);
      if (invitation) return invitation;
      return {
        compteExistant: true,
        error:
          "Tu as déjà un compte avec cet email (tu as déjà postulé ou été booké·e). Connecte-toi pour valider ta candidature : tes infos seront remplies.",
      };
    }
    const telephoneNormalise = telephone.replace(/\s+/g, "");
    const { data: memeNom, error: nomError } = await supabase
      .from("figurants")
      .select("id, email, telephone")
      .ilike("nom", echapperMotif(nom))
      .eq("est_comedien", false);
    if (nomError) return { error: "Impossible de vérifier ton compte pour le moment. Réessaie." };
    const doublon = (memeNom ?? []).find((f) => f.telephone?.replace(/\s+/g, "") === telephoneNormalise);
    if (doublon) {
      const invitation = doublon.email
        ? await invitationPourFicheSansCompte(doublon.id, annonce.projet_id, `/postuler/${publicToken}`)
        : null;
      if (invitation) return invitation;
      return {
        compteExistant: true,
        error: doublon.email
          ? `Un compte existe déjà à ton nom avec ce numéro, sous l'adresse ${emailMasque(doublon.email)}. Connecte-toi avec cette adresse pour valider ta candidature.`
          : "Un profil existe déjà à ton nom avec ce numéro. Contacte le casting pour le récupérer.",
      };
    }

    const { data: newFigurant, error: figurantError } = await supabase
      .from("figurants")
      .insert({
        ...champsProfil,
        ...(formulaireAvecAptitudes(formData) ? lireAptitudes(formData) : {}),
        prenom,
        nom,
        email: email.toLowerCase(),
        telephone,
        date_naissance: dateNaissance,
        temporaire,
        temporaire_projet_id: temporaire ? annonce.projet_id : null,
        acces_compte: true,
      })
      .select("id")
      .single();
    if (figurantError || !newFigurant) {
      if (figurantError?.code === "23505") {
        return { compteExistant: true, error: "Tu as déjà un compte avec cet email. Connecte-toi pour postuler." };
      }
      return { error: figurantError?.message ?? "Création du compte impossible." };
    }
    figurantId = newFigurant.id;
    const legal = await saveGuardiansFromForm(figurantId, formData, dateNaissance, email);
    if (legal.error) {
      const { error: cleanupError } = await supabase.from("figurants").delete().eq("id", figurantId);
      if (cleanupError) return { error: "La création du compte est incomplète. Contacte le casting avant de réessayer." };
      return legal;
    }
    const mdp = await definirMotDePasse(figurantId, motDePasse);
    if (mdp.error) {
      const { error: cleanupError } = await supabase.from("figurants").delete().eq("id", figurantId);
      if (cleanupError) return { error: "La création du compte est incomplète. Contacte le casting avant de réessayer." };
      return { error: "Création du compte impossible, réessaie." };
    }
    compteCree = true;
    // Connecté·e tout de suite (accès activé à la création, sans l'email
    // « ajouté·e à une date de tournage », faux ici) : si la suite échoue,
    // un nouvel essai passe par le compte au lieu de « déjà un compte ».
    await createFigurantSession(figurantId);
  }

  if (session) {
    const legal = await saveGuardiansFromForm(figurantId, formData, dateNaissance, session.email ?? email);
    if (legal.error) return legal;
  }

  // On n'écrase le lien existant que si un nouveau a été fourni — sinon un
  // candidat qui repostule sans le ressaisir (formulaire pas pré-rempli, pas
  // connecté) ne doit pas effacer celui déjà enregistré sur sa fiche.
  if (lienBandeDemo) {
    // Le lien est secondaire : son échec ne doit pas empêcher la candidature (BUG-13 : toléré volontairement).
    await upsertFigurantLienByLabel(supabase, figurantId, LIEN_BANDE_DEMO, lienBandeDemo);
  }

  const { data: candidature, error: candidatureError } = await supabase
    .from("candidatures")
    .insert({
      figurant_id: figurantId,
      annonce_id: annonce.id,
      message,
      date_naissance: dateNaissance,
    })
    .select("id")
    .single();

  if (candidatureError || !candidature) {
    if (candidatureError?.code === "23505") {
      return { error: "Tu as déjà postulé à cette annonce avec cet email." };
    }
    return { error: candidatureError?.message ?? "Erreur inconnue." };
  }

  const reponses = choix.reponses.map((r) => ({ candidature_id: candidature.id, ...r }));
  if (reponses.length > 0) {
    const { error: reponsesError } = await supabase.from("candidature_reponses").insert(reponses);
    if (reponsesError) {
      const { error: rollbackError } = await supabase.from("candidatures").delete().eq("id", candidature.id);
      return { error: rollbackError
        ? "Enregistrement incomplet : contacte l'équipe de casting avant de réessayer."
        : "Réponses non enregistrées. Réessaie ta candidature." };
    }
  }

  const disponibilites = choix.disponibilites.map((d) => ({ candidature_id: candidature.id, ...d }));
  if (disponibilites.length > 0) {
    const { error: disponibilitesError } = await supabase.from("candidature_disponibilites").insert(disponibilites);
    if (disponibilitesError) {
      const { error: rollbackError } = await supabase.from("candidatures").delete().eq("id", candidature.id);
      return { error: rollbackError
        ? "Enregistrement incomplet : contacte l'équipe de casting avant de réessayer."
        : "Disponibilités non enregistrées. Réessaie ta candidature." };
    }
  }

  const photosResultat = await enregistrerPhotosCandidature(figurantId, candidature.id, formData, demandeVehicule);
  if (photosResultat.error) {
    // Candidature annulée (réponses et dispos suivent en cascade) : un
    // nouvel essai repart de zéro au lieu de « déjà postulé ».
    const { error: rollbackError } = await supabase.from("candidatures").delete().eq("id", candidature.id);
    return { error: rollbackError
      ? "Enregistrement incomplet : contacte l'équipe de casting avant de réessayer."
      : photosResultat.error };
  }

  // Profils cochés, puis partenaire : un échec annule la candidature (un nouvel essai repart de zéro).
  const annulerCandidature = async (message: string, ficheCreee?: string) => {
    const { error: rollbackError } = await supabase.from("candidatures").delete().eq("id", candidature.id);
    if (ficheCreee) await supabase.from("figurants").delete().eq("id", ficheCreee);
    return { error: rollbackError ? "Enregistrement incomplet : contacte l'équipe de casting avant de réessayer." : message };
  };
  if (profilsChoisis.length > 0) {
    const { error: profilsError } = await supabase
      .from("candidature_profils")
      .insert(profilsChoisis.map((profil_id) => ({ candidature_id: candidature.id, profil_id })));
    if (profilsError) return annulerCandidature("Profils non enregistrés. Réessaie ta candidature.");
  }
  let partenaireId: string | null = null;
  if (partenaire) {
    const fiche = await ficheDuPartenaire(partenaire, figurantId);
    if ("error" in fiche) return annulerCandidature(fiche.error);
    const { count: photosExistantes } = fiche.creee
      ? { count: 0 }
      : await supabase.from("figurant_photos").select("id", { count: "exact", head: true }).eq("figurant_id", fiche.id);
    if (fiche.creee || photosExistantes === 0) {
      const photos = await photosDuPartenaire(fiche.id, formData);
      if (photos.error) return annulerCandidature(photos.error, fiche.creee ? fiche.id : undefined);
    }
    const { error: lienError } = await supabase
      .from("candidature_partenaires")
      .insert({ candidature_id: candidature.id, figurant_id: fiche.id });
    if (lienError) {
      return annulerCandidature("Ton ou ta partenaire n'a pas pu être ajouté·e. Réessaie ta candidature.", fiche.creee ? fiche.id : undefined);
    }
    partenaireId = fiche.id;
    // Lien « Crée ton compte » au ou à la partenaire (sans compte). Un échec n'annule pas la
    // candidature : l'équipe peut renvoyer l'invitation depuis la fiche.
    const invitation = await envoyerInvitationCompte(partenaireId, annonce.projet_id, null, {
      intro: `${prenom} ${nom} vous a inscrit·e en couple à l'annonce de casting « ${annonce.titre} ».`,
    }).catch(() => null);
    if (invitation && typeof invitation === "object") console.error("[postulerAnnonce] invitation partenaire", invitation.erreur);
    // Déjà un compte : pas de lien à créer, mais un mail pour le ou la prévenir de son inscription.
    if (invitation === "compte_existant") {
      const info = await prevenirPartenaireInscrit(partenaireId, annonce.projet_id, {
        parQui: nomComplet({ prenom, nom }),
        annonce: annonce.titre,
      }).catch(() => null);
      if (info && typeof info === "object") console.error("[postulerAnnonce] mail au partenaire déjà inscrit", info.erreur);
    }
  }

  await createNotification("candidature", `${prenom} ${nom}${partenaire ? ` (en couple avec ${partenaire.prenom} ${partenaire.nom})` : ""} a postulé à ${annonce.titre}`, {
    figurantId,
    projetId: annonce.projet_id,
    annonceId: annonce.id,
    lien: `/candidatures/${candidature.id}`,
  });

  revalidatePath("/candidatures");
  return { success: true, compteCree };
}

// Photos d'une candidature : chaque emplacement reçoit soit un nouveau
// fichier (ajouté aussi à la photothèque du compte, sans limite — jamais
// ignoré), soit une photo déjà sur le compte (champ « <emplacement>__existante »,
// qui doit appartenir à ce compte). Le lien candidature ↔ photos est gardé
// dans candidature_photos.
async function enregistrerPhotosCandidature(
  figurantId: string,
  candidatureId: string,
  formData: FormData,
  demandeVehicule: boolean
): Promise<{ error?: string }> {
  const supabase = createAdminClient();
  const selfieDate = str(formData, "selfie_date") ?? new Date().toISOString().slice(0, 10);
  const emplacements: { champ: string; type: "portrait" | "pied" | "selfie" | "vehicule" | "autre" }[] = [
    { champ: "photo_portrait", type: "portrait" },
    { champ: "photo_pied", type: "pied" },
    { champ: "photo_selfie", type: "selfie" },
    { champ: "photo_vehicule", type: "vehicule" },
    { champ: "photo_extra", type: "autre" },
    // La photo du véhicule n'est prise que si l'annonce le demande.
  ].filter((e) => demandeVehicule || e.type !== "vehicule") as { champ: string; type: "portrait" | "pied" | "selfie" | "vehicule" | "autre" }[];

  const existantes = emplacements.flatMap(({ champ, type }) =>
    formData
      .getAll(`${champ}__existante`)
      .filter((v): v is string => typeof v === "string" && v.length > 0)
      .map((id) => ({ id, type }))
  );
  const { data: autorisees, error: photosError } =
    existantes.length > 0
      ? await supabase
          .from("figurant_photos")
          .select("id")
          .eq("figurant_id", figurantId)
          .in(
            "id",
            existantes.map((e) => e.id)
          )
      : { data: [] as { id: string }[], error: null };
  if (photosError || !autorisees) return { error: "Impossible de vérifier les photos de ton compte. Réessaie." };
  const idsAutorises = new Set(autorisees.map((p) => p.id));
  if (existantes.some((p) => !idsAutorises.has(p.id))) return { error: "Certaines photos ne sont plus disponibles sur ton compte. Choisis-les à nouveau." };

  const liens: { candidature_id: string; photo_id: string; emplacement: string; ordre: number }[] = [];
  const ajouter = (photoId: string, emplacement: string) => {
    if (liens.some((l) => l.photo_id === photoId)) return;
    liens.push({ candidature_id: candidatureId, photo_id: photoId, emplacement, ordre: liens.length });
  };

  for (const { champ, type } of emplacements) {
    for (const fichier of formData.getAll(champ)) {
      if (!(fichier instanceof File) || fichier.size === 0) continue;
      const res = await insertFigurantPhoto(supabase, figurantId, type, fichier, {
        priseLe: type === "selfie" ? selfieDate : null,
      });
      if (res.error || !res.id) return { error: `Une photo n'a pas pu être enregistrée (${res.error ?? "erreur"}). Réessaie.` };
      ajouter(res.id, type);
    }
    for (const e of existantes.filter((x) => x.type === type)) {
      if (idsAutorises.has(e.id)) ajouter(e.id, type);
    }
  }

  // Portrait, pied et selfie doivent tous être rattachés : une même photo du compte choisie pour deux emplacements
  // ne compte qu'une fois, et une candidature enregistrée à moitié (constaté le 29/11/2026) est pire qu'une erreur.
  const manquants = (["portrait", "pied", "selfie"] as const).filter((e) => !liens.some((l) => l.emplacement === e));
  if (manquants.length > 0) {
    return {
      error: `Ta candidature n'a pas pu être enregistrée avec toutes ses photos (manque : ${manquants.join(", ")}). Choisis une photo différente pour chaque emplacement, puis réessaie.`,
    };
  }
  if (liens.length > 0) {
    const { error } = await supabase.from("candidature_photos").insert(liens);
    if (error) return { error: error.message };
  }
  return {};
}

// Ne touche jamais onglet_id — c'est OngletPicker (setCandidatureOnglet) qui
// s'en charge, séparément, pour ne pas écraser le rangement à chaque
// sauvegarde de fonction/cachet.
export async function updateCandidature(id: string, formData: FormData) {
  const accessError = await checkCandidatureAccess(id);
  if (accessError) throw new Error(accessError);

  const fonction_assignee = str(formData, "fonction_assignee");
  const cachet_assigne = str(formData, "cachet_assigne") as Cachet | null;

  const supabase = createAdminClient();
  const { error } = await supabase.from("candidatures")
    .update({ fonction_assignee, cachet_assigne }).eq("id", id);
  if (error) throw new Error("Impossible de mettre à jour la candidature.");

  revalidatePath("/candidatures");
}

// Rangement pur — ne crée jamais de booking ni n'active l'accès au compte.
// Le seul déclencheur de ces deux effets est le transfert réel vers une
// journée (voir createBookingFromDrop).
export async function setCandidatureOnglet(id: string, ongletId: string | null) {
  const accessError = await checkCandidatureAccess(id);
  if (accessError) return { error: accessError };

  const supabase = createAdminClient();
  if (ongletId) {
    const ongletError = await checkOngletMatchesAnnonces(ongletId, [id]);
    if (ongletError) return { error: ongletError };
  }
  const avant = await lireOngletsAvant([id]);
  if (avant.length !== 1 || avant[0].id !== id) return { error: "Impossible de vérifier l’état de la candidature. Réessaie." };
  const { error } = await supabase.from("candidatures").update({ onglet_id: ongletId }).eq("id", id);
  if (error) return { error: "Impossible de ranger la candidature. Réessaie." };
  revalidatePath("/candidatures");
  try {
    await appliquerMessagesOut(avant, ongletId);
  } catch {
    return { error: "La candidature a été rangée, mais le message associé n’a pas pu être mis à jour. Vérifie sa messagerie." };
  }
  return { success: true as const };
}

export async function setCandidaturesOngletBulk(ids: string[], ongletId: string | null) {
  const selected = validateCandidatureBulkIds(ids);
  if (!selected.ok) return { error: selected.error };
  if (selected.ids.length === 0) return { success: true as const };

  const supabase = createAdminClient();
  // service_role bypasses RLS: prove that *every* requested row exists, and
  // resolve its project, before updating even one candidature.
  const { data: candidatures, error: candidaturesError } = await supabase
    .from("candidatures").select("id, annonce_id").in("id", selected.ids);
  if (candidaturesError || !candidatures || candidatures.length !== selected.ids.length ||
      new Set(candidatures.map((c) => c.id)).size !== selected.ids.length) {
    return { error: "Sélection de candidatures incomplète ou indisponible." };
  }
  const annonceIds = Array.from(new Set(candidatures.map((c) => c.annonce_id)));
  const { data: annonces, error: annoncesError } = await supabase
    .from("annonces").select("id, projet_id").in("id", annonceIds);
  if (annoncesError || !annonces || annonces.length !== annonceIds.length ||
      new Set(annonces.map((a) => a.id)).size !== annonceIds.length) {
    return { error: "Impossible de vérifier les projets des candidatures." };
  }
  for (const projetId of new Set(annonces.map((a) => a.projet_id))) {
    const accessError = await checkProjetAccess(projetId);
    if (accessError) return { error: accessError };
  }

  if (ongletId) {
    const ongletError = await checkOngletMatchesAnnonces(ongletId, selected.ids);
    if (ongletError) return { error: ongletError };
  }

  const avant = await lireOngletsAvant(selected.ids);
  const avantIds = new Set(avant.map((c) => c.id));
  if (avant.length !== selected.ids.length || avantIds.size !== selected.ids.length || selected.ids.some((id) => !avantIds.has(id))) {
    return { error: "Impossible de vérifier l’état des candidatures. Réessaie." };
  }
  const { data: updated, error } = await supabase.from("candidatures")
    .update({ onglet_id: ongletId }).in("id", selected.ids).select("id");
  if (error || !updated || updated.length !== selected.ids.length) {
    return { error: "Rangement incomplet. Actualise la liste avant de réessayer." };
  }
  revalidatePath("/candidatures");
  try {
    await appliquerMessagesOut(avant, ongletId);
  } catch {
    return { error: "Les candidatures ont été rangées, mais les messages associés n’ont pas tous pu être mis à jour. Vérifie les messageries." };
  }
  return { success: true as const };
}

// Un onglet propre à une annonce ne peut ranger que des candidatures de
// cette annonce ; un onglet commun (annonce_id null) va partout.
async function checkOngletMatchesAnnonces(ongletId: string, candidatureIds: string[]): Promise<string | null> {
  const supabase = createAdminClient();
  const { data: onglet } = await supabase
    .from("candidature_onglets")
    .select("annonce_id")
    .eq("id", ongletId)
    .maybeSingle();
  if (!onglet) return "Onglet introuvable.";
  if (!onglet.annonce_id) return null;
  const { data: candidatures, error } = await supabase.from("candidatures")
    .select("annonce_id").in("id", candidatureIds);
  if (error || !candidatures || candidatures.length !== candidatureIds.length) {
    return "Impossible de vérifier les candidatures de cet onglet.";
  }
  if (candidatures.some((c) => c.annonce_id !== onglet.annonce_id)) {
    return "Cet onglet appartient à une autre annonce.";
  }
  return null;
}

// Créé sur l'annonce en cours, jamais en commun : les onglets communs sont
// ceux posés par la migration (Retenu, Peut-être, OUT).
export async function createCandidatureOnglet(nom: string, annonceId: string) {
  const trimmed = nom.trim();
  if (!trimmed) return { error: "Nom d'onglet requis." };

  const supabase = createAdminClient();
  const { data: annonce } = await supabase.from("annonces").select("projet_id").eq("id", annonceId).maybeSingle();
  if (!annonce) return { error: "Annonce introuvable." };
  const accessError = await checkProjetAccess(annonce.projet_id);
  if (accessError) return { error: accessError };

  const { data: existant } = await supabase
    .from("candidature_onglets")
    .select("id")
    .ilike("nom", trimmed)
    .or(`annonce_id.is.null,annonce_id.eq.${annonceId}`)
    .limit(1)
    .maybeSingle();
  if (existant) return { onglet: existant };

  const { data: maxOrdre } = await supabase
    .from("candidature_onglets")
    .select("ordre")
    .lt("ordre", 99)
    .order("ordre", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { data: onglet, error } = await supabase
    .from("candidature_onglets")
    .insert({ nom: trimmed, couleur: "default", fixe: false, ordre: (maxOrdre?.ordre ?? 0) + 1, annonce_id: annonceId })
    .select("id, nom, couleur, fixe, ordre, annonce_id, annonce_date_id")
    .single();

  if (error) return { error: error.message };
  revalidatePath("/candidatures");
  return { onglet };
}

const PHOTO_ORDER = ["portrait", "pied", "selfie", "tenue", "autre", "vehicule", "casting"];

export async function getCandidatureTriData(id: string): Promise<{ error?: string; data?: TriCandidature }> {
  const accessError = await checkCandidatureAccess(id);
  if (accessError) return { error: accessError };

  const supabase = createAdminClient();
  const { data: c } = await supabase
    .from("candidatures")
    .select(
      "id, annonce_id, onglet_id, message, created_at, annonces(projet_id, demande_vehicule), figurants(id, prenom, nom, ville, code_postal, genre, date_naissance, taille_cm, poids_kg, pointure, veste, pantalon, a_vehicule, vehicule_voiture, vehicule_velo, vehicule_moto, vehicule_scooter, compte_myrole)"
    )
    .eq("id", id)
    .single<{
      id: string;
      annonce_id: string;
      annonces: { projet_id: string; demande_vehicule: boolean } | null;
      onglet_id: string | null;
      message: string | null;
      created_at: string;
      figurants: {
        id: string;
        prenom: string;
        nom: string;
        ville: string | null;
        code_postal: string | null;
        genre: string | null;
        date_naissance: string | null;
        taille_cm: number | null;
        poids_kg: number | null;
        pointure: number | null;
        veste: string | null;
        pantalon: string | null;
        a_vehicule: boolean | null;
        vehicule_velo: boolean;
        vehicule_moto: boolean;
        vehicule_scooter: boolean;
        vehicule_voiture: boolean;
        compte_myrole: boolean;
      } | null;
    }>();
  if (!c?.figurants) return { error: "Candidature introuvable." };
  const f = c.figurants;

  const [
    photosByFigurant,
    photosParCandidature,
    { data: reponses },
    { data: dispos },
    { data: lien },
    tournages,
    { data: annonceDates },
    { data: joursPrevus },
  ] = await Promise.all([
    getPhotosByFigurantId([f.id]),
    getPhotosParCandidature([id]),
    supabase
      .from("candidature_reponses")
      .select("reponse, precision_texte, annonce_questions(label)")
      .eq("candidature_id", id)
      .returns<{ reponse: boolean | null; precision_texte: string | null; annonce_questions: { label: string } | null }[]>(),
    supabase
      .from("candidature_disponibilites")
      .select("disponible, annonce_date_id")
      .eq("candidature_id", id),
    supabase.from("figurant_liens").select("url").eq("figurant_id", f.id).eq("label", LIEN_BANDE_DEMO).maybeSingle(),
    getTournagesConfirmesCount([f.id]),
    supabase.from("annonce_dates").select("id, date").eq("annonce_id", c.annonce_id).order("date"),
    c.onglet_id
      ? supabase.from("candidature_onglets").select("annonce_date_id").eq("id", c.onglet_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const { data: bookingsJours } =
    c.annonces && (annonceDates ?? []).length > 0
      ? await supabase
          .from("bookings")
          .select("date")
          .eq("projet_id", c.annonces.projet_id)
          .eq("figurant_id", f.id)
          .in("date", (annonceDates ?? []).map((d) => d.date))
      : { data: [] as { date: string }[] };
  const dispoByDate = new Map((dispos ?? []).map((d) => [d.annonce_date_id, d.disponible]));
  // « Prévu » = rangé dans l'onglet de cette journée.
  const prevus = new Set(joursPrevus?.annonce_date_id ? [joursPrevus.annonce_date_id] : []);
  const bookesLe = new Set((bookingsJours ?? []).map((b) => b.date));

  const demandeVehicule = c.annonces?.demande_vehicule === true;
  const rank = (type: string) => {
    const i = PHOTO_ORDER.indexOf(type);
    return i === -1 ? PHOTO_ORDER.length : i;
  };
  // Photos envoyées ou reprises pour cette annonce ; sinon celles du compte.
  const photos = (photosParCandidature.get(id) ?? photosByFigurant.get(f.id) ?? [])
    .filter((p): p is typeof p & { url: string } => !!p.url)
    // Le véhicule (photo et mention) n'apparaît que si l'annonce le demande.
    .filter((p) => p.type !== "vehicule" || demandeVehicule)
    .sort((a, b) => rank(a.type) - rank(b.type))
    .map((p) => ({ url: p.url, type: p.type }));

  const vehicule =
    !demandeVehicule || f.a_vehicule === null
      ? null
      : f.a_vehicule
        ? [f.vehicule_voiture && "voiture", f.vehicule_velo && "vélo", f.vehicule_moto && "moto", f.vehicule_scooter && "scooter"].filter(Boolean).join(", ") ||
          "oui"
        : "non";

  return {
    data: {
      id: c.id,
      onglet_id: c.onglet_id,
      message: c.message,
      created_at: c.created_at,
      figurant: {
        id: f.id,
        prenom: f.prenom,
        nom: f.nom,
        ville: f.ville,
        code_postal: f.code_postal,
        genre: f.genre,
        age: computeAge(f.date_naissance),
        taille_cm: f.taille_cm,
        poids_kg: f.poids_kg,
        pointure: f.pointure,
        veste: f.veste,
        pantalon: f.pantalon,
        vehicule,
        compte_myrole: f.compte_myrole,
      },
      photos,
      questions: (reponses ?? [])
        .filter((r) => r.annonce_questions)
        .map((r) => ({ label: r.annonce_questions!.label, reponse: r.reponse, precision: r.precision_texte })),
      jours: (annonceDates ?? []).map((d) => ({
        id: d.id,
        date: d.date,
        disponible: dispoByDate.get(d.id) ?? false,
        prevu: prevus.has(d.id),
        dansLaJournee: bookesLe.has(d.date),
      })),
      lienBandeDemo: lien?.url ?? null,
      tournagesConfirmes: tournages.get(f.id) ?? 0,
      alerteDistance: await alerteDistancePourFigurant(supabase, c.annonce_id, f.id),
    },
  };
}

// Renomme un onglet créé sur une annonce. Les onglets communs (Retenu, Peut-être), OUT et les journées
// (nommés d'après leur date) gardent leur nom : le rangement rapide et le classeur s'appuient dessus.
export async function renameCandidatureOnglet(id: string, nom: string) {
  if (typeof id !== "string" || !UUID.test(id)) return { error: "Onglet invalide." };
  const propre = typeof nom === "string" ? nom.trim().replace(/\s+/g, " ") : "";
  if (!propre) return { error: "Nom d'onglet requis." };
  if (propre.length > 60) return { error: "60 caractères au maximum." };

  const supabase = createAdminClient();
  const { data: onglet, error: lookupError } = await supabase
    .from("candidature_onglets")
    .select("fixe, annonce_id, annonce_date_id")
    .eq("id", id)
    .maybeSingle();
  if (lookupError) return { error: "Impossible de vérifier cet onglet." };
  if (!onglet || onglet.fixe || !onglet.annonce_id || onglet.annonce_date_id) {
    return { error: "Cet onglet ne peut pas être renommé." };
  }
  const { data: annonce, error: annonceError } = await supabase
    .from("annonces")
    .select("projet_id")
    .eq("id", onglet.annonce_id)
    .maybeSingle();
  if (annonceError || !annonce) return { error: "Projet de l'onglet introuvable." };
  const denied = await checkProjetAccess(annonce.projet_id);
  if (denied) return { error: denied };

  // Même règle qu'à la création : pas deux onglets du même nom sur l'annonce, onglets communs compris.
  const { data: homonyme } = await supabase
    .from("candidature_onglets")
    .select("id")
    .ilike("nom", echapperMotif(propre))
    .or(`annonce_id.is.null,annonce_id.eq.${onglet.annonce_id}`)
    .neq("id", id)
    .limit(1)
    .maybeSingle();
  if (homonyme) return { error: "Un onglet porte déjà ce nom." };

  const { data: renomme, error } = await supabase
    .from("candidature_onglets")
    .update({ nom: propre })
    .eq("id", id)
    .eq("fixe", false)
    .eq("annonce_id", onglet.annonce_id)
    .is("annonce_date_id", null)
    .select("id, nom")
    .maybeSingle();
  if (error || !renomme) return { error: "Renommage impossible. Réessaie." };
  revalidatePath("/candidatures");
  return { onglet: renomme };
}

export async function deleteCandidatureOnglet(id: string) {
  const supabase = createAdminClient();
  const { data: onglet, error: lookupError } = await supabase.from("candidature_onglets")
    .select("fixe, annonce_id").eq("id", id).maybeSingle();
  if (lookupError) return { error: "Impossible de vérifier cet onglet." };
  // Shared tabs and fixed tabs are part of the application's global workflow.
  if (!onglet || onglet.fixe || !onglet.annonce_id) {
    return { error: "Cet onglet ne peut pas être supprimé." };
  }
  const { data: annonce, error: annonceError } = await supabase.from("annonces")
    .select("projet_id").eq("id", onglet.annonce_id).maybeSingle();
  if (annonceError || !annonce) return { error: "Projet de l'onglet introuvable." };
  const denied = await checkProjetAccess(annonce.projet_id);
  if (denied) return { error: denied };

  const { data: deleted, error } = await supabase.from("candidature_onglets")
    .delete().eq("id", id).eq("fixe", false).eq("annonce_id", onglet.annonce_id)
    .select("id").maybeSingle();
  if (error || !deleted) return { error: "Suppression impossible. Réessaie." };
  revalidatePath("/candidatures");
  return { success: true as const };
}

// Jours (dates de l'annonce) de plusieurs candidatures, chargés à la demande : la vue Carte ne les envoie plus pour les
// 1200 candidat·es d'un coup (80 jours chacun, la plus grosse part de la page), seulement pour ceux qu'on envoie en booking.
// Même calcul que la page : « prévu » = rangé dans l'onglet de la journée, « dansLaJournee » = déjà en booking ce jour-là.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HORS_JOURNEE: BookingStatut[] = ["annulé", "indisponible"];

export async function getJoursDesCandidatures(
  annonceId: string,
  candidatureIds: string[]
): Promise<{ error?: string; jours?: Record<string, JourCandidature[]> }> {
  if (typeof annonceId !== "string" || !UUID.test(annonceId)) return { error: "Annonce invalide." };
  if (!Array.isArray(candidatureIds) || candidatureIds.length > 3000 || !candidatureIds.every((id) => typeof id === "string" && UUID.test(id))) {
    return { error: "Sélection invalide." };
  }
  if (candidatureIds.length === 0) return { jours: {} };
  const supabase = createAdminClient();
  const { data: annonce } = await supabase.from("annonces").select("projet_id").eq("id", annonceId).maybeSingle();
  if (!annonce) return { error: "Annonce introuvable." };
  const denied = await checkProjetAccess(annonce.projet_id);
  if (denied) return { error: denied };

  const dates = await getAnnonceDates(annonceId);
  if (dates.length === 0) return { jours: Object.fromEntries(candidatureIds.map((id) => [id, []])) };
  const dateIds = dates.map((d) => d.id);
  const [onglets, dispos, bookings] = await Promise.all([
    getOngletsForAnnonce(annonceId),
    lireDisposAnnonce(supabase, annonceId, dateIds),
    fetchAll<{ figurant_id: string; date: string; statut: BookingStatut }>((from, to) =>
      supabase
        .from("bookings")
        .select("figurant_id, date, statut")
        .eq("projet_id", annonce.projet_id)
        .in("date", dates.map((d) => d.date))
        .order("id")
        .range(from, to)
        .returns<{ figurant_id: string; date: string; statut: BookingStatut }[]>()
    ),
  ]);
  if (dispos.error) return { error: "Impossible de charger les disponibilités." };
  if (bookings.error) return { error: "Impossible de charger les bookings." };

  // Les candidatures demandées (de cette annonce seulement), par paquets : une requête à mille identifiants échoue.
  const candidatures: { id: string; onglet_id: string | null; figurant_id: string | null }[] = [];
  for (let i = 0; i < candidatureIds.length; i += 150) {
    const { data, error } = await supabase
      .from("candidatures")
      .select("id, onglet_id, figurant_id")
      .eq("annonce_id", annonceId)
      .in("id", candidatureIds.slice(i, i + 150));
    if (error) return { error: "Impossible de charger les candidatures." };
    candidatures.push(...(data ?? []));
  }

  const ongletParDate = new Map(onglets.filter((o) => o.annonce_date_id).map((o) => [o.annonce_date_id!, o.id]));
  const dansLaJournee = new Set(
    bookings.data.filter((b) => !HORS_JOURNEE.includes(b.statut)).map((b) => `${b.figurant_id}|${b.date}`)
  );
  const disposParCandidature = new Map(dispos.data.map((d) => [d.candidature_id, new Set(d.positions.map((p) => dateIds[p - 1]))]));

  const jours: Record<string, JourCandidature[]> = {};
  for (const c of candidatures) {
    jours[c.id] = dates
      .filter((d) => ongletParDate.has(d.id))
      .map((d) => ({
        id: d.id,
        date: d.date,
        disponible: disposParCandidature.get(c.id)?.has(d.id) ?? false,
        prevu: !!c.onglet_id && c.onglet_id === ongletParDate.get(d.id),
        dansLaJournee: !!c.figurant_id && dansLaJournee.has(`${c.figurant_id}|${d.date}`),
      }));
  }
  return { jours };
}
