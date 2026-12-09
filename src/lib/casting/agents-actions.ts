"use server";

import { equipeAgents } from "@/lib/agents/equipe";
import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkProjetAccess, getCurrentProfile } from "@/lib/auth/session";
import { comedienPoolIdFor } from "@/lib/figurants/comedien-privacy";
import {
  cheminsSurFiche,
  ficheDepuisProposition,
  idPhotoSurFiche,
  lireProposition,
  recopierPhotosSurFiche,
  retirerProfilDeProposition,
  type RoleCible,
} from "./agents-fiche";
import { sendEmail } from "@/lib/email/send";
import { getProjetEmailCredentials } from "@/lib/projets/email";
import { getProjetSignatureOrOwnerName } from "@/lib/projets/signature";
import { getSiteOrigin } from "@/lib/partage/data";
import { projetNomPublic } from "@/lib/projets/types";
import { equipesModeles } from "@/lib/templates/equipe";
import { composerMailAgent, composerRetourAgent } from "./agents-mail";
import { enregistrerModeleAgent } from "./agents-modeles";
import { chargerPdfPourMail, pdfDesRolesOuverts } from "./agents-pdf";
import { lirePage, nomSurLaPage, telechargerPhoto } from "./page-comedien";
import { lienPropre } from "./lien-page";

// Lien spécial agent — côté équipe : créer les liens (un par agent), ouvrir des
// rôles aux agents, traiter les propositions reçues. Chaque action revérifie
// l'accès au projet concerné.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BUCKET = "agent-propositions";

// Trouve l'agent dans la base commune (par l'id choisi dans les suggestions, sinon
// par email, sinon par nom) ou l'y ajoute. Un agent déjà connu n'est jamais modifié :
// seuls ses champs vides sont complétés.
async function agentDeLaBase(
  agentId: string | undefined,
  champs: { nom: string; agence: string | null; email: string | null }
): Promise<string | null> {
  const supabase = createAdminClient();
  // Répertoire de l'équipe de la personne connectée seulement (09/12/2026).
  const { lecture, ecriture } = await equipeAgents();
  if (!ecriture) return null;
  let existant: { id: string; agence: string | null; email: string | null } | null = null;
  if (agentId) {
    const { data } = await supabase.from("agents").select("id, agence, email").eq("id", agentId).in("equipe_id", lecture).maybeSingle();
    existant = data;
  }
  if (!existant && champs.email) {
    const { data } = await supabase.from("agents").select("id, agence, email").eq("equipe_id", ecriture).ilike("email", champs.email.replace(/[\\%_]/g, "\\$&")).limit(1).maybeSingle();
    existant = data;
  }
  if (!existant) {
    const { data } = await supabase.from("agents").select("id, agence, email").eq("equipe_id", ecriture).ilike("nom", champs.nom.replace(/[\\%_]/g, "\\$&")).limit(1).maybeSingle();
    existant = data;
  }
  if (existant) {
    const completer: Record<string, string> = {};
    if (!existant.agence && champs.agence) completer.agence = champs.agence;
    if (!existant.email && champs.email) completer.email = champs.email;
    if (Object.keys(completer).length > 0) {
      await supabase.from("agents").update({ ...completer, updated_at: new Date().toISOString() }).eq("id", existant.id);
    }
    return existant.id;
  }
  const { data: cree } = await supabase
    .from("agents")
    .insert({ nom: champs.nom, agence: champs.agence, email: champs.email?.toLowerCase() ?? null, equipe_id: ecriture })
    .select("id")
    .single();
  return cree?.id ?? null;
}

export async function creerAgent(
  projetId: string,
  champs: { nom: string; agence?: string; email?: string; afficherRepliques?: boolean; agentId?: string }
): Promise<{ id?: string; error?: string }> {
  const accessError = await checkProjetAccess(projetId);
  if (accessError) return { error: accessError };
  const nom = champs.nom.replace(/\s+/g, " ").trim().slice(0, 80);
  const email = (champs.email ?? "").trim().toLowerCase();
  if (!nom) return { error: "Donne le nom de l'agent." };
  if (email && !EMAIL_RE.test(email)) return { error: "Adresse email invalide." };
  const agence = champs.agence?.trim().slice(0, 80) || null;

  // Rattaché à la base commune des agents (créé là-bas s'il n'y est pas encore).
  const baseId = await agentDeLaBase(champs.agentId, { nom, agence, email: email || null });

  const { data, error } = await createAdminClient()
    .from("casting_agents")
    .insert({
      projet_id: projetId,
      agent_id: baseId,
      nom,
      agence,
      email: email || null,
      afficher_repliques: !!champs.afficherRepliques,
    })
    .select("id")
    .single();
  if (error) return { error: error.message };
  revalidatePath("/casting/agents");
  return { id: data.id };
}

async function agentAvecAcces(agentId: string): Promise<{ projetId?: string; error?: string }> {
  const { data } = await createAdminClient().from("casting_agents").select("projet_id").eq("id", agentId).maybeSingle();
  if (!data) return { error: "Agent introuvable." };
  const accessError = await checkProjetAccess(data.projet_id);
  if (accessError) return { error: accessError };
  return { projetId: data.projet_id };
}

// Active / coupe le lien d'un agent, ou change l'accès aux répliques d'essai.
export async function majAgent(
  agentId: string,
  patch: { actif?: boolean; afficherRepliques?: boolean }
): Promise<{ error?: string }> {
  const acces = await agentAvecAcces(agentId);
  if (acces.error) return { error: acces.error };
  const maj: Record<string, boolean> = {};
  if (patch.actif !== undefined) maj.actif = patch.actif;
  if (patch.afficherRepliques !== undefined) maj.afficher_repliques = patch.afficherRepliques;
  if (Object.keys(maj).length === 0) return {};
  const { error } = await createAdminClient().from("casting_agents").update(maj).eq("id", agentId);
  if (error) return { error: error.message };
  revalidatePath("/casting/agents");
  return {};
}

// Montre (ou cache) les répliques d'essai à TOUS les agents du projet d'un coup.
export async function afficherRepliquesATous(projetId: string, afficher: boolean): Promise<{ error?: string }> {
  const accessError = await checkProjetAccess(projetId);
  if (accessError) return { error: accessError };
  const { error } = await createAdminClient()
    .from("casting_agents")
    .update({ afficher_repliques: afficher })
    .eq("projet_id", projetId);
  if (error) return { error: error.message };
  revalidatePath("/casting/agents");
  return {};
}

// Supprime l'agent, son lien et ses propositions (les profils déjà acceptés restent).
export async function supprimerAgent(agentId: string): Promise<{ error?: string }> {
  const acces = await agentAvecAcces(agentId);
  if (acces.error) return { error: acces.error };
  const supabase = createAdminClient();
  const { data: props } = await supabase.from("casting_propositions_agents").select("photos").eq("agent_id", agentId);
  const chemins = (props ?? []).flatMap((p) => p.photos as string[]);
  if (chemins.length > 0) await supabase.storage.from(BUCKET).remove(chemins);
  const { error } = await supabase.from("casting_agents").delete().eq("id", agentId);
  if (error) return { error: error.message };
  revalidatePath("/casting/agents");
  return {};
}

// Ouvre (ou ferme) des rôles aux agents : ils apparaissent (ou disparaissent) de tous les liens agents.
export async function ouvrirRolesAuxAgents(
  projetId: string,
  roleIds: string[],
  ouvert: boolean
): Promise<{ error?: string }> {
  const accessError = await checkProjetAccess(projetId);
  if (accessError) return { error: accessError };
  const supabase = createAdminClient();
  for (let i = 0; i < roleIds.length; i += 100) {
    const { error } = await supabase
      .from("casting_roles")
      .update({ ouvert_agents: ouvert })
      .eq("projet_id", projetId)
      .in("id", roleIds.slice(i, i + 100));
    if (error) return { error: error.message };
  }
  revalidatePath("/casting");
  revalidatePath("/casting/agents");
  return {};
}

// Accepte (« retient ») une proposition. Depuis le 08/12/2026 la personne est déjà dans le rôle dès l'envoi de
// l'agent (fiche sans coordonnées, avec celles de l'agent) : retenir confirme la proposition, la déplace dans un autre
// rôle si besoin et finit de recopier ses photos. Les propositions plus anciennes, encore sans fiche, la créent ici.
// `roleId` : rôle où mettre le profil si ce n'est pas celui que l'agent visait (un autre rôle du même projet).
export async function accepterProposition(propositionId: string, roleId?: string): Promise<{ error?: string; entryId?: string }> {
  const supabase = createAdminClient();
  const p = await lireProposition(supabase, propositionId);
  if (!p) return { error: "Proposition introuvable." };
  const accessError = await checkProjetAccess(p.projet_id);
  if (accessError) return { error: accessError };
  if (p.statut !== "en_attente") return { error: "Cette proposition a déjà été traitée." };
  if (!p.casting_roles && !roleId) return { error: "Le rôle n'existe plus : choisis un autre rôle." };

  // Rôle de destination : celui visé par l'agent, ou celui que tu choisis dans ce projet.
  let roleCible: RoleCible | null = p.casting_roles ? { id: p.role_id, ...p.casting_roles } : null;
  if (roleId && roleId !== p.role_id) {
    const { data: autre } = await supabase
      .from("casting_roles")
      .select("id, nom, mode, photo_labels")
      .eq("id", roleId)
      .eq("projet_id", p.projet_id)
      .maybeSingle<RoleCible>();
    if (!autre) return { error: "Ce rôle n'existe pas dans ce projet." };
    roleCible = autre;
  }
  if (!roleCible) return { error: "Le rôle n'existe plus : choisis un autre rôle." };

  let entryId = p.entry_id;
  if (entryId && roleCible.id !== p.role_id) {
    // Déjà dans le Casting : on le déplace dans le rôle choisi (sauf s'il y est déjà, auquel cas on garde celle-là).
    const { data: entree } = await supabase.from("casting_entries").select("figurant_id").eq("id", entryId).maybeSingle();
    const { data: dejaLa } = entree
      ? await supabase.from("casting_entries").select("id").eq("role_id", roleCible.id).eq("figurant_id", entree.figurant_id).maybeSingle()
      : { data: null };
    if (dejaLa) {
      await supabase.from("figurant_photos").update({ casting_entry_id: dejaLa.id }).eq("casting_entry_id", entryId);
      await supabase.from("casting_entries").delete().eq("id", entryId);
      entryId = dejaLa.id;
    } else {
      await supabase.from("casting_entries").update({ role_id: roleCible.id, mode: roleCible.mode }).eq("id", entryId);
    }
    await supabase.from("casting_propositions_agents").update({ entry_id: entryId, role_id: roleCible.id }).eq("id", p.id);
  }
  if (!entryId) {
    const cree = await ficheDepuisProposition(supabase, p, roleCible, comedienPoolIdFor(await getCurrentProfile()));
    if (cree.error || !cree.entryId) return { error: cree.error ?? "Entrée dans le rôle impossible." };
    entryId = cree.entryId;
  }

  // Photos : celles qui ne sont pas encore sur la fiche y sont recopiées ; ensuite on n'en garde plus de copie.
  const recopie = await recopierPhotosSurFiche(supabase, p.id);
  const fin = await lireProposition(supabase, p.id);
  const surFiche = cheminsSurFiche(fin?.photos_sur_fiche);
  const toutes = (fin?.photos ?? []).every((c) => surFiche.has(c));
  await supabase
    .from("casting_propositions_agents")
    .update({
      statut: "acceptee",
      // Le rôle où le profil est vraiment entré (peut différer de celui visé par l'agent).
      role_id: roleCible.id,
      entry_id: entryId,
      traite_le: new Date().toISOString(),
      ...(toutes ? { photos: [], photos_sur_fiche: [] } : {}),
    })
    .eq("id", propositionId);
  if (toutes && (fin?.photos.length ?? 0) > 0) await supabase.storage.from(BUCKET).remove(fin!.photos);

  revalidatePath("/casting");
  revalidatePath("/casting/agents");
  return recopie.error ? { entryId, error: "Profil ajouté, mais certaines photos n'ont pas pu être reprises." } : { entryId };
}

// Refuse une proposition : si la personne était déjà dans le rôle (fiche dès la proposition), elle en est retirée ;
// la fiche créée pour cette seule proposition disparaît aussi. Les photos de la proposition ne sont pas gardées.
export async function refuserProposition(propositionId: string): Promise<{ error?: string }> {
  const supabase = createAdminClient();
  const p = await lireProposition(supabase, propositionId);
  if (!p) return { error: "Proposition introuvable." };
  const accessError = await checkProjetAccess(p.projet_id);
  if (accessError) return { error: accessError };
  if (p.statut !== "en_attente") return { error: "Cette proposition a déjà été traitée." };

  await retirerProfilDeProposition(supabase, p);
  await supabase
    .from("casting_propositions_agents")
    .update({ statut: "refusee", traite_le: new Date().toISOString(), photos: [], photos_sur_fiche: [], entry_id: null })
    .eq("id", propositionId);
  if (p.photos.length > 0) await supabase.storage.from(BUCKET).remove(p.photos);
  revalidatePath("/casting");
  revalidatePath("/casting/agents");
  return {};
}

// ----- Envoi groupé des liens -----

export type CibleEnvoiAgent = { lienId?: string; baseId?: string };
export type ResultatEnvoiAgent = { nom: string; ok: boolean; message: string };

const MAX_ENVOIS = 30;

// Envoie à plusieurs agents d'un coup leur lien personnel, par email. Pour un agent de
// la base qui n'a pas encore de lien sur ce projet, le lien est créé à ce moment-là.
// Chaque envoi est indépendant : une adresse refusée n'arrête pas les autres.
export async function envoyerLiensAgents(
  projetId: string,
  cibles: CibleEnvoiAgent[],
  sujetModele: string,
  corpsModele: string,
  afficherRepliques: boolean,
  joindrePdf = false
): Promise<{ resultats?: ResultatEnvoiAgent[]; error?: string }> {
  const accessError = await checkProjetAccess(projetId);
  if (accessError) return { error: accessError };
  if (cibles.length === 0) return { error: "Choisis au moins un agent." };
  if (cibles.length > MAX_ENVOIS) return { error: `${MAX_ENVOIS} agents au maximum par envoi.` };
  if (!sujetModele.trim() || !corpsModele.trim()) return { error: "Le message ne peut pas être vide." };

  const supabase = createAdminClient();
  // Boîte d'envoi du projet : jamais une adresse qui n'est pas la tienne.
  const { credentials, error: erreurBoite } = await getProjetEmailCredentials(supabase, projetId);
  if (erreurBoite) return { error: erreurBoite };

  const [{ data: projet }, signature, origin] = await Promise.all([
    supabase.from("projets").select("nom, confidentiel, nom_code").eq("id", projetId).maybeSingle(),
    getProjetSignatureOrOwnerName(supabase, projetId),
    getSiteOrigin(),
  ]);
  const nomProjet = projetNomPublic(projet);
  const resultats: ResultatEnvoiAgent[] = [];

  // PDF des rôles ouverts aux agents, joints à chaque mail. Chargés une fois avant la boucle : si c'est impossible
  // (fichier perdu, total trop lourd), rien n'est envoyé et le message dit quoi corriger.
  let pdfJoints: { filename: string; content: Buffer }[] = [];
  if (joindrePdf) {
    const charge = await chargerPdfPourMail(await pdfDesRolesOuverts(projetId));
    if (charge.error) return { error: charge.error };
    pdfJoints = charge.attachments ?? [];
  }

  for (const cible of cibles) {
    // 1. L'agent et son lien (créé s'il n'existe pas encore).
    let lien: { id: string; nom: string; email: string | null; token: string; actif: boolean } | null = null;
    let nomAffiche = "Agent";
    if (cible.lienId) {
      const { data } = await supabase
        .from("casting_agents")
        .select("id, nom, email, token, actif")
        .eq("id", cible.lienId)
        .eq("projet_id", projetId)
        .maybeSingle();
      lien = data;
      nomAffiche = data?.nom ?? nomAffiche;
    } else if (cible.baseId) {
      const { data: base } = await supabase.from("agents").select("id, nom, agence, email").eq("id", cible.baseId).in("equipe_id", (await equipeAgents()).lecture).maybeSingle();
      if (!base) {
        resultats.push({ nom: nomAffiche, ok: false, message: "Agent introuvable dans la base." });
        continue;
      }
      nomAffiche = base.nom;
      const { data: existant } = await supabase
        .from("casting_agents")
        .select("id, nom, email, token, actif")
        .eq("projet_id", projetId)
        .eq("agent_id", base.id)
        .maybeSingle();
      lien = existant;
      if (!lien) {
        const { data: cree } = await supabase
          .from("casting_agents")
          .insert({ projet_id: projetId, agent_id: base.id, nom: base.nom, agence: base.agence, email: base.email, afficher_repliques: afficherRepliques })
          .select("id, nom, email, token, actif")
          .single();
        lien = cree;
      }
      // L'adresse de la base fait foi (le lien peut avoir été créé sans email).
      if (lien && base.email && lien.email !== base.email) lien = { ...lien, email: base.email };
    }
    if (!lien) {
      resultats.push({ nom: nomAffiche, ok: false, message: "Lien introuvable." });
      continue;
    }
    if (!lien.actif) {
      resultats.push({ nom: lien.nom, ok: false, message: "Son lien est coupé : réactive-le avant de l'envoyer." });
      continue;
    }
    if (!lien.email) {
      resultats.push({ nom: lien.nom, ok: false, message: "Pas d'adresse email pour cet agent." });
      continue;
    }

    // 2. Le mail, personnalisé.
    const valeurs = { agent: lien.nom, projet: nomProjet, lien: `${origin}/agent/${lien.token}`, signature };
    const sujet = sujetModele.replaceAll("{projet}", nomProjet).replaceAll("{agent}", lien.nom).slice(0, 200);
    const corps = composerMailAgent(corpsModele, valeurs);
    const res = await sendEmail(lien.email, sujet, corps, credentials, pdfJoints.length ? { attachments: pdfJoints } : undefined);
    if (res.error) {
      resultats.push({ nom: lien.nom, ok: false, message: res.error });
      continue;
    }
    await supabase.from("casting_agents").update({ dernier_envoi_le: new Date().toISOString() }).eq("id", lien.id);
    resultats.push({
      nom: lien.nom,
      ok: true,
      message: `Envoyé à ${lien.email}${pdfJoints.length ? ` avec ${pdfJoints.length} PDF` : ""}`,
    });
  }

  // Chaque envoi est gardé comme modèle de l'équipe : le prochain message repart de celui-ci, et les précédents
  // restent réutilisables. Seulement si au moins un mail est vraiment parti.
  if (resultats.some((r) => r.ok)) {
    const { ecriture } = await equipesModeles(await getCurrentProfile());
    if (ecriture) await enregistrerModeleAgent({ equipeId: ecriture, projetId, nomProjet, sujet: sujetModele, corps: corpsModele });
  }

  revalidatePath("/casting/agents");
  return { resultats };
}

// Retire un message de la liste des modèles réutilisables (réservé à l'équipe qui l'a enregistré).
export async function supprimerModeleAgent(modeleId: string): Promise<{ error?: string }> {
  const supabase = createAdminClient();
  const { data: modele } = await supabase
    .from("casting_agents_modeles")
    .select("equipe_id")
    .eq("id", modeleId)
    .maybeSingle<{ equipe_id: string }>();
  if (!modele) return {};
  const { lecture } = await equipesModeles(await getCurrentProfile());
  if (!lecture.includes(modele.equipe_id)) return { error: "Ce modèle n'est pas à ton équipe." };
  const { error } = await supabase.from("casting_agents_modeles").delete().eq("id", modeleId);
  if (error) return { error: "Suppression impossible. Réessaie." };
  revalidatePath("/casting/agents");
  return {};
}

// Retour par mail à un agent sur ses propositions (retenues ou non). Un seul destinataire, le message est celui
// que tu as relu : {agent}, {projet} et {signature} sont remplis ici. N'enregistre rien et n'ajoute aucun lien.
export async function envoyerRetourAgent(lienId: string, sujetModele: string, corpsModele: string): Promise<{ error?: string; message?: string }> {
  if (!sujetModele.trim() || !corpsModele.trim()) return { error: "Le message ne peut pas être vide." };
  const supabase = createAdminClient();
  const { data: lien } = await supabase.from("casting_agents").select("id, projet_id, nom, email, actif").eq("id", lienId).maybeSingle();
  if (!lien) return { error: "Agent introuvable." };
  const accessError = await checkProjetAccess(lien.projet_id);
  if (accessError) return { error: accessError };
  if (!lien.email) return { error: "Pas d'adresse email pour cet agent." };

  const { credentials, error: erreurBoite } = await getProjetEmailCredentials(supabase, lien.projet_id);
  if (erreurBoite) return { error: erreurBoite };
  const [{ data: projet }, signature] = await Promise.all([
    supabase.from("projets").select("nom, confidentiel, nom_code").eq("id", lien.projet_id).maybeSingle(),
    getProjetSignatureOrOwnerName(supabase, lien.projet_id),
  ]);
  const nomProjet = projetNomPublic(projet);
  const sujet = sujetModele.replaceAll("{projet}", nomProjet).replaceAll("{agent}", lien.nom).slice(0, 200);
  const corps = composerRetourAgent(corpsModele, { agent: lien.nom, projet: nomProjet, signature });
  const res = await sendEmail(lien.email, sujet, corps, credentials);
  if (res.error) return { error: res.error };
  return { message: `Retour envoyé à ${lien.email}.` };
}

// ----- Page de comédien·ne donnée par l'agent -----

const MAX_PHOTOS_PROPOSITION = 8;
const MAX_PHOTOS_IMPORTEES = 6;
const BUDGET_MS = 25_000;

export type ApercuPage = {
  titre: string | null;
  description: string | null;
  site: string | null;
  ajoutees: number;
  /** Faux : le nom de la proposition ne figure pas sur la page (rien n'est importé sans ta confirmation). */
  nomVerifie: boolean;
};

type LignePropositionPage = {
  id: string;
  projet_id: string;
  prenom: string;
  nom: string;
  lien_page: string | null;
  photos: string[];
  statut: string;
  entry_id: string | null;
};

// En attente, ou déjà retenue (la personne est dans le Casting : les photos vont sur sa fiche).
function pagePeutEtreImportee(p: { statut: string; entry_id: string | null }): boolean {
  return p.statut === "en_attente" || (p.statut === "acceptee" && !!p.entry_id);
}

// Lit la page de comédien·ne de la proposition et en importe les photos, qui s'ajoutent à celles de la proposition.
// On vérifie d'abord que le nom de la personne figure sur la page : sinon rien n'est importé (sauf `forcer`), pour ne
// pas mettre la photo d'une autre personne. Les photos suivent le chemin de celles de l'agent : reprises sur le profil
// à l'acceptation, effacées au refus. Relancer ne crée pas de doublons.
async function importerPourProposition(p: LignePropositionPage, forcer: boolean, delaiFinMs: number): Promise<{ error?: string; apercu?: ApercuPage }> {
  if (!pagePeutEtreImportee(p)) return { error: p.statut === "refusee" ? "Cette proposition a été refusée." : "Ce profil n'est plus dans le Casting." };
  if (!p.lien_page) return { error: "L'agent n'a pas donné de lien vers une page : ajoute-le à la main." };

  const { page, urlFinale, error } = await lirePage(p.lien_page);
  if (error || !page) return { error: error ?? "Page illisible." };
  const apercu: ApercuPage = { titre: page.titre, description: page.description, site: page.site, ajoutees: 0, nomVerifie: nomSurLaPage(p.prenom, p.nom, page, urlFinale ?? p.lien_page) };
  if (!apercu.nomVerifie && !forcer) return { apercu };

  const supabase = createAdminClient();
  const photos = [...p.photos];
  for (const source of page.images) {
    if (photos.length >= MAX_PHOTOS_PROPOSITION || apercu.ajoutees >= MAX_PHOTOS_IMPORTEES || Date.now() > delaiFinMs) break;
    const chemin = `${p.projet_id}/${p.id}/page-${createHash("sha1").update(source).digest("hex").slice(0, 10)}.jpg`;
    if (photos.includes(chemin)) continue; // déjà importée
    const jpeg = await telechargerPhoto(source);
    if (!jpeg) continue;
    const { error: uploadError } = await supabase.storage.from(BUCKET).upload(chemin, jpeg, { contentType: "image/jpeg", upsert: false });
    if (uploadError) continue;
    photos.push(chemin);
    apercu.ajoutees++;
  }
  if (apercu.ajoutees > 0) {
    const { error: majError } = await supabase.from("casting_propositions_agents").update({ photos }).eq("id", p.id).neq("statut", "refusee");
    if (majError) {
      await supabase.storage.from(BUCKET).remove(photos.slice(p.photos.length));
      return { error: "Photos non enregistrées, réessaie." };
    }
    // Déjà dans le Casting (fiche dès la proposition) : les photos vont aussi tout de suite sur sa fiche.
    await recopierPhotosSurFiche(supabase, p.id);
  }
  return { apercu };
}

const COLONNES_PAGE = "id, projet_id, prenom, nom, lien_page, photos, statut, entry_id";

// Une proposition. `forcer` : importer même si le nom ne figure pas sur la page (après ta confirmation).
export async function importerPhotosDePage(propositionId: string, forcer = false): Promise<{ error?: string; apercu?: ApercuPage }> {
  const supabase = createAdminClient();
  const { data: p } = await supabase.from("casting_propositions_agents").select(COLONNES_PAGE).eq("id", propositionId).maybeSingle<LignePropositionPage>();
  if (!p) return { error: "Proposition introuvable." };
  const accessError = await checkProjetAccess(p.projet_id);
  if (accessError) return { error: accessError };
  const res = await importerPourProposition(p, forcer, Date.now() + BUDGET_MS);
  revalidatePath("/casting/agents");
  return res;
}

// L'agent s'est trompé de lien (ou n'en a pas mis) : le bon lien, saisi à la main, remplace le sien — sur la
// proposition et sur la fiche (lien « Page comédien·ne » de la carte Casting) — puis ses photos sont importées comme
// d'habitude (nom vérifié sur la page, sinon « Importer quand même »).
export async function corrigerLienPage(propositionId: string, lienSaisi: string, forcer = false): Promise<{ error?: string; apercu?: ApercuPage; lien?: string }> {
  const lien = lienPropre(String(lienSaisi ?? ""));
  if (!lien) return { error: "Colle l'adresse de sa page." };
  if (lien === "invalide") return { error: "Ce n'est pas une adresse web (ex. https://agence.fr/comedien)." };
  const supabase = createAdminClient();
  const { data: p } = await supabase.from("casting_propositions_agents").select(COLONNES_PAGE).eq("id", propositionId).maybeSingle<LignePropositionPage>();
  if (!p) return { error: "Proposition introuvable." };
  const accessError = await checkProjetAccess(p.projet_id);
  if (accessError) return { error: accessError };
  if (!pagePeutEtreImportee(p)) return { error: p.statut === "refusee" ? "Cette proposition a été refusée." : "Ce profil n'est plus dans le Casting." };

  // Le lien ne remplace celui de l'agent qu'une fois la page confirmée (son nom y figure, ou « Importer quand même ») :
  // une page collée par erreur ne change rien.
  const res = await importerPourProposition({ ...p, lien_page: lien }, forcer, Date.now() + BUDGET_MS);
  const erreurLien = !res.error && res.apercu && (res.apercu.nomVerifie || forcer) ? await enregistrerLienPage(supabase, p, lien) : null;
  revalidatePath("/casting/agents");
  revalidatePath("/casting");
  return erreurLien ? { ...res, error: erreurLien, lien } : { ...res, lien };
}

// Le bon lien remplace celui de l'agent : sur la proposition, et sur la fiche (lien « Page comédien·ne » de la carte).
async function enregistrerLienPage(supabase: ReturnType<typeof createAdminClient>, p: LignePropositionPage, lien: string): Promise<string | null> {
  if (lien === p.lien_page) return null;
  const { error } = await supabase.from("casting_propositions_agents").update({ lien_page: lien }).eq("id", p.id);
  if (error) return "Photos importées, mais le lien n'a pas été enregistré : réessaie.";
  if (!p.entry_id) return null;
  const { data: entree } = await supabase.from("casting_entries").select("figurant_id").eq("id", p.entry_id).maybeSingle<{ figurant_id: string }>();
  if (!entree) return null;
  const { data: liens } = await supabase.from("figurant_liens").select("id, url").eq("figurant_id", entree.figurant_id).returns<{ id: string; url: string }[]>();
  const ancien = p.lien_page ? (liens ?? []).find((l) => l.url === p.lien_page) : undefined;
  if ((liens ?? []).some((l) => l.url === lien)) {
    if (ancien) await supabase.from("figurant_liens").delete().eq("id", ancien.id);
  } else if (ancien) {
    await supabase.from("figurant_liens").update({ url: lien, label: "Page comédien·ne" }).eq("id", ancien.id);
  } else {
    await supabase.from("figurant_liens").insert({ figurant_id: entree.figurant_id, label: "Page comédien·ne", url: lien });
  }
  return null;
}

export type ResultatPhotosAgent = { propositionId: string; nom: string; etat: "ok" | "vide" | "nom" | "erreur" | "non_traitee"; ajoutees: number; message: string };

const SIMULTANES = 3;
const BUDGET_LOT_MS = 50_000;

// Toutes les propositions en attente d'un agent qui ont un lien de page. Le nom est vérifié pour chacune : celles dont
// le nom ne figure pas sur la page sont laissées de côté (tu peux les forcer une par une). Quelques pages à la fois,
// dans une limite de temps : ce qui n'a pas pu être lu est signalé, il suffit de relancer.
// `forcerIds` (bouton « Importer quand même ») : seulement ces propositions-là, importées même si le nom n'est pas
// trouvé sur la page — c'est toi qui as vérifié que ce sont les bonnes photos.
export async function importerPhotosDeLAgent(lienId: string, forcerIds?: string[]): Promise<{ error?: string; resultats?: ResultatPhotosAgent[] }> {
  const aForcer = new Set(Array.isArray(forcerIds) ? forcerIds : []);
  const forcer = aForcer.size > 0;
  const supabase = createAdminClient();
  const { data: lien } = await supabase.from("casting_agents").select("id, projet_id").eq("id", lienId).maybeSingle<{ id: string; projet_id: string }>();
  if (!lien) return { error: "Agent introuvable." };
  const accessError = await checkProjetAccess(lien.projet_id);
  if (accessError) return { error: accessError };
  const { data } = await supabase
    .from("casting_propositions_agents")
    .select(COLONNES_PAGE)
    .eq("agent_id", lien.id)
    .eq("statut", "en_attente")
    .not("lien_page", "is", null)
    .order("created_at")
    .returns<LignePropositionPage[]>();
  const lignes = forcer ? (data ?? []).filter((p) => aForcer.has(p.id)) : (data ?? []);
  if (lignes.length === 0) return { error: "Aucune proposition en attente de cet agent n'a de lien vers une page." };

  const fin = Date.now() + BUDGET_LOT_MS;
  const resultats: ResultatPhotosAgent[] = lignes.map((p) => ({ propositionId: p.id, nom: `${p.prenom} ${p.nom.toUpperCase()}`, etat: "non_traitee", ajoutees: 0, message: "Pas eu le temps : relance." }));
  let suivant = 0;
  async function ouvrier() {
    while (suivant < lignes.length && Date.now() < fin) {
      const i = suivant++;
      const res = await importerPourProposition(lignes[i], forcer, fin);
      const r = resultats[i];
      if (res.error) Object.assign(r, { etat: "erreur", message: res.error });
      else if (res.apercu && !res.apercu.nomVerifie && !forcer) Object.assign(r, { etat: "nom", message: `Son nom ne figure pas sur la page${res.apercu.titre ? ` (« ${res.apercu.titre} »)` : ""} : rien importé.` });
      else if (res.apercu && res.apercu.ajoutees > 0) Object.assign(r, { etat: "ok", ajoutees: res.apercu.ajoutees, message: `${res.apercu.ajoutees} photo${res.apercu.ajoutees > 1 ? "s" : ""} importée${res.apercu.ajoutees > 1 ? "s" : ""}.` });
      else Object.assign(r, { etat: "vide", message: res.apercu?.nomVerifie ? "Nom vérifié, mais aucune nouvelle photo trouvée sur la page." : "Aucune nouvelle photo trouvée sur la page." });
    }
  }
  await Promise.all(Array.from({ length: Math.min(SIMULTANES, lignes.length) }, ouvrier));
  revalidatePath("/casting/agents");
  return { resultats };
}

// Retire une photo d'une proposition en attente (par exemple une image sans rapport, importée depuis la page).
export async function retirerPhotoProposition(propositionId: string, chemin: string): Promise<{ error?: string }> {
  const supabase = createAdminClient();
  const { data: p } = await supabase
    .from("casting_propositions_agents")
    .select("projet_id, photos, photos_sur_fiche, statut")
    .eq("id", propositionId)
    .maybeSingle<{ projet_id: string; photos: string[]; photos_sur_fiche: string[] | null; statut: string }>();
  if (!p) return { error: "Proposition introuvable." };
  const accessError = await checkProjetAccess(p.projet_id);
  if (accessError) return { error: accessError };
  if (p.statut !== "en_attente") return { error: "Cette proposition a déjà été traitée." };
  if (!p.photos.includes(chemin)) return {};
  const { error } = await supabase
    .from("casting_propositions_agents")
    .update({
      photos: p.photos.filter((c) => c !== chemin),
      photos_sur_fiche: (p.photos_sur_fiche ?? []).filter((s) => s.split("#")[0] !== chemin),
    })
    .eq("id", propositionId);
  if (error) return { error: "Suppression impossible. Réessaie." };
  await supabase.storage.from(BUCKET).remove([chemin]);
  // Fiche dès la proposition : la copie de cette photo sur sa fiche part avec.
  const idFiche = idPhotoSurFiche(p.photos_sur_fiche, chemin);
  if (idFiche) {
    const { data: photo } = await supabase.from("figurant_photos").select("storage_path").eq("id", idFiche).maybeSingle<{ storage_path: string }>();
    if (photo) {
      await supabase.from("figurant_photos").delete().eq("id", idFiche);
      await supabase.storage.from("figurant-photos").remove([photo.storage_path]);
    }
    revalidatePath("/casting");
  }
  revalidatePath("/casting/agents");
  return {};
}

// Nom de la personne d'après sa page. Les sites mettent souvent le nom de l'agence en premier (« REGART | Camille
// Verschuere ») : on rassemble les titres (h1, h2, titre de la page découpé), on écarte le nom du site, et on préfère
// celui dont les mots figurent dans le lien (…/camille_verschuere.html).
function nomDepuisPage(page: { titre: string | null; entetes: string[]; site: string | null }, url: string): { prenom: string; nom: string } | null {
  const norm = (v: string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  let chemin = "";
  try {
    chemin = norm(decodeURIComponent(new URL(url).pathname));
  } catch {}
  const site = norm(page.site ?? "");
  const candidats = [...page.entetes, ...(page.titre ?? "").split(/\s[|–—-]\s|\s*[|–—]\s*/)]
    .map((c) => c.replace(/\s+/g, " ").trim())
    .filter((c) => {
      const mots = c.split(" ");
      return mots.length >= 2 && mots.length <= 5 && c.length <= 60 && !(site && norm(c).includes(site)) && !/\d/.test(c);
    });
  const dansLeLien = candidats.find((c) => c.split(" ").every((m) => chemin.includes(norm(m))));
  const choisi = dansLeLien ?? candidats[0];
  if (!choisi) return null;
  const mots = choisi.split(" ");
  return { prenom: mots[0], nom: mots.slice(1).join(" ") };
}

export type ResultatAjoutLien = { lien: string; ok: boolean; nom?: string; message?: string };

// Un agent propose des profils à l'oral : on colle les liens de leurs pages sur le site de l'agence, et chaque lien
// devient une proposition de cet agent (nom et photos repris de la page), à traiter comme les autres dans
// « 📥 Propositions ». Au plus 10 liens à la fois.
export async function ajouterProfilsParLiens(
  projetId: string,
  lienAgentId: string,
  roleId: string,
  liensBruts: string
): Promise<{ error?: string; resultats?: ResultatAjoutLien[] }> {
  const accessError = await checkProjetAccess(projetId);
  if (accessError) return { error: accessError };
  const supabase = createAdminClient();
  const [{ data: agent }, { data: role }] = await Promise.all([
    supabase.from("casting_agents").select("id").eq("id", lienAgentId).eq("projet_id", projetId).maybeSingle(),
    supabase.from("casting_roles").select("id").eq("id", roleId).eq("projet_id", projetId).maybeSingle(),
  ]);
  if (!agent) return { error: "Choisis l'agent." };
  if (!role) return { error: "Choisis le rôle." };
  const liens = [...new Set(liensBruts.split(/[\s,;]+/).map((l) => l.trim()).filter((l) => /^https?:\/\//i.test(l) || /^[\w-]+(\.[\w-]+)+\//.test(l)))]
    .map((l) => (/^https?:\/\//i.test(l) ? l : `https://${l}`));
  if (liens.length === 0) return { error: "Colle au moins un lien de page (https://…)." };
  if (liens.length > 10) return { error: "10 liens au plus à la fois." };

  const finMs = Date.now() + 50_000;
  const resultats: ResultatAjoutLien[] = [];
  for (const lien of liens) {
    if (Date.now() > finMs) {
      resultats.push({ lien, ok: false, message: "Pas eu le temps : relance avec ce lien." });
      continue;
    }
    const { page, urlFinale, error } = await lirePage(lien);
    if (error || !page) {
      resultats.push({ lien, ok: false, message: error ?? "Page illisible." });
      continue;
    }
    const nom = nomDepuisPage(page, urlFinale ?? lien);
    if (!nom) {
      resultats.push({ lien, ok: false, message: "Nom introuvable sur la page : ajoute ce profil à la main." });
      continue;
    }
    const { data: cree, error: insertError } = await supabase
      .from("casting_propositions_agents")
      .insert({ projet_id: projetId, agent_id: agent.id, role_id: role.id, prenom: nom.prenom, nom: nom.nom, lien_page: urlFinale ?? lien, note: "Ajouté·e depuis le site de l'agence (proposition à l'oral)." })
      .select(COLONNES_PAGE)
      .single<LignePropositionPage>();
    if (insertError || !cree) {
      resultats.push({ lien, ok: false, message: "Proposition non enregistrée." });
      continue;
    }
    // Nom lu sur la page elle-même : photos importées sans redemander.
    await importerPourProposition(cree, true, Math.min(finMs, Date.now() + 12_000));
    resultats.push({ lien, ok: true, nom: `${nom.prenom} ${nom.nom.toUpperCase()}` });
  }
  revalidatePath("/casting/agents");
  return { resultats };
}
