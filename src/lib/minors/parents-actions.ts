"use server";
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentProfile, checkProjetAccess } from "@/lib/auth/session";
import { hasSectionAccess } from "@/lib/auth/sections";
import { getSiteOrigin } from "@/lib/partage/data";
import { sendEmail } from "@/lib/email/send";
import { formatDateShort } from "@/lib/format-date";
import { staffDossier, dossierContents, tokenHash } from "./dossiers";
import { ageOnDate, todayInParis } from "./model";
import { saveGuardiansFromForm } from "./data";

type Resultat = { error?: string; success?: string };
const FICHE_SECU = "/documents/numero-secu-enfant-acfda.pdf";
const JOUR = 24 * 60 * 60 * 1000;
const rafraichir = (project: string) => { revalidatePath(`/projets/${project}/mineurs`); revalidatePath("/bookings"); };

// Mails du site : adresse de support (comme l'invitation à créer son compte).
function boiteSysteme() {
  const user = process.env.MAIL_SYSTEME_USER?.trim();
  const pass = process.env.MAIL_SYSTEME_PASSWORD?.replace(/\s+/g, "");
  const host = process.env.MAIL_SYSTEME_HOST?.trim() || undefined;
  const port = Number(process.env.MAIL_SYSTEME_PORT) || undefined;
  return user && pass ? { user, pass, host, port } : null;
}

// « ✉️ Envoyer aux parents » : un lien de dépôt neuf (les anciens liens de dépôt du dossier sont coupés), envoyé aux
// deux représentants avec la liste des documents, l'avertissement sur la durée du lien et la fiche « numéro de
// sécurité sociale de l'enfant » en pièce jointe.
export async function envoyerLienParents(dossierId: string): Promise<Resultat> {
  const access = await staffDossier(dossierId); if (!access) return { error: "Non autorisé." };
  const content = await dossierContents(access.dossier);
  if (!content.guardians) return { error: "Complète d’abord les représentants légaux dans le dossier." };
  const destinataires = [content.guardians.first, ...("absence_reason" in content.guardians.second ? [] : [content.guardians.second])];
  const admin = createAdminClient();
  const { data: projet } = await admin.from("projets").select("nom").eq("id", access.dossier.projet_id).maybeSingle();

  const maintenant = new Date();
  const { error: coupe } = await admin.from("minor_links").update({ revoked_at: maintenant.toISOString() }).eq("dossier_id", dossierId).in("kind", ["guardian_1", "guardian_2"]).is("revoked_at", null);
  if (coupe) return { error: "Lien non créé." };
  const token = randomBytes(32).toString("hex");
  const expire = new Date(maintenant.getTime() + 7 * JOUR);
  const { data: lien, error } = await admin.from("minor_links").insert({ dossier_id: dossierId, token_hash: tokenHash(token), kind: "guardian_1", expires_at: expire.toISOString() }).select("id").single();
  if (error || !lien) return { error: "Lien non créé." };

  const origine = await getSiteOrigin();
  const url = `${origine}/mineurs/depot/${token}`;
  const age = ageOnDate(access.child.date_naissance, access.dossier.tournage_debut ?? todayInParis());
  const pieces = ["Autorisation parentale signée par les deux représentants légaux (elle est pré-remplie : à télécharger depuis le lien, imprimer, compléter et signer)",
    ...(age !== null && age < 16 ? content.requirements.filter(r => r.required).map(r => r.label) : [])];
  const dateLimite = new Intl.DateTimeFormat("fr-FR", { dateStyle: "full", timeZone: "Europe/Paris" }).format(expire);
  let jointe: { filename: string; content: Buffer }[] = [];
  try {
    const res = await fetch(`${origine}${FICHE_SECU}`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (res.ok) jointe = [{ filename: "Numero-de-securite-sociale-de-votre-enfant.pdf", content: Buffer.from(await res.arrayBuffer()) }];
  } catch { /* sans pièce jointe : le lien vers la fiche reste dans le mail */ }

  let envoyes = 0; const echecs: string[] = [];
  for (const parent of destinataires) {
    const corps = [
      `Bonjour ${parent.prenom},`,
      "",
      `Votre enfant ${access.child.prenom} ${access.child.nom} est pressenti·e pour participer au tournage « ${projet?.nom ?? "en préparation"} »${access.dossier.tournage_debut && access.dossier.tournage_fin ? `, prévu du ${formatDateShort(access.dossier.tournage_debut)} au ${formatDateShort(access.dossier.tournage_fin)}` : ""}.`,
      "Pour constituer son dossier, merci de déposer les documents ci-dessous sur ce lien privé :",
      url,
      "",
      "DOCUMENTS À DÉPOSER",
      ...pieces.map(p => `- ${p}`),
      "",
      `⚠️ ATTENTION : CE LIEN EXPIRE LE ${dateLimite.toUpperCase()} (7 jours).`,
      "Passé cette date, il ne fonctionnera plus et les documents manquants bloqueront la participation de votre enfant. Vous pouvez déposer les documents en plusieurs fois, au fur et à mesure. Si vous avez besoin de plus de temps, répondez à ce mail avant l’échéance : nous pourrons prolonger le lien.",
      "",
      "NUMÉRO DE SÉCURITÉ SOCIALE DE VOTRE ENFANT",
      "La production a besoin du numéro de sécurité sociale propre à votre enfant (pas le vôtre) : dans le cadre d’un contrat de travail, l’URSSAF ne prend pas le numéro des parents. Tout enfant né en France en a un. Pour l’obtenir : connectez-vous au compte ameli.fr du parent, demandez une « attestation de droits » en PDF ; le numéro de votre enfant figure en bas de cette attestation. Vous pouvez aussi appeler votre caisse en précisant que c’est un employeur qui le demande.",
      jointe.length ? "La marche à suivre détaillée est dans la fiche jointe à ce mail (document de l’ACFDA)." : `La marche à suivre détaillée : ${origine}${FICHE_SECU}`,
      "",
      "Ce lien est personnel : ne le transférez pas. Le dépôt ne vaut pas validation, notre équipe vérifie chaque document.",
      "",
      "Merci et à bientôt,",
      "L’équipe casting",
    ].join("\n");
    const envoi = await sendEmail(parent.email, `Dossier de ${access.child.prenom} — documents à déposer avant le ${formatDateShort(expire.toISOString().slice(0, 10))}`, corps, boiteSysteme(), { attachments: jointe });
    if (envoi.error) echecs.push(`${parent.prenom} ${parent.nom} : ${envoi.error}`); else envoyes++;
  }
  if (envoyes === 0) {
    await admin.from("minor_links").update({ revoked_at: new Date().toISOString() }).eq("id", lien.id);
    rafraichir(access.dossier.projet_id);
    return { error: `Mail non envoyé. ${echecs.join(" · ")}` };
  }
  await admin.from("minor_links").update({ sent_at: new Date().toISOString(), sent_count: envoyes }).eq("id", lien.id);
  rafraichir(access.dossier.projet_id);
  return echecs.length ? { success: `Lien envoyé à ${envoyes} représentant.`, error: `Non envoyé : ${echecs.join(" · ")}` } : { success: `Lien envoyé à ${envoyes} représentant${envoyes > 1 ? "s" : ""}, valable jusqu’au ${dateLimite}.` };
}

// « Allonger de 7 jours » : repousse l'échéance du lien de dépôt en cours (60 jours maximum depuis sa création).
export async function allongerLienParents(dossierId: string): Promise<Resultat> {
  const access = await staffDossier(dossierId); if (!access) return { error: "Non autorisé." };
  const admin = createAdminClient();
  const { data: lien } = await admin.from("minor_links").select("id,created_at,expires_at").eq("dossier_id", dossierId).in("kind", ["guardian_1", "guardian_2"]).is("revoked_at", null).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!lien) return { error: "Aucun lien de dépôt en cours : envoie-le d’abord aux parents." };
  const plafond = Date.parse(lien.created_at) + 60 * JOUR;
  const nouvelle = Math.min(Math.max(Date.parse(lien.expires_at), Date.now()) + 7 * JOUR, plafond);
  if (nouvelle <= Date.parse(lien.expires_at)) return { error: "Ce lien a atteint sa durée maximale (60 jours) : renvoie un nouveau lien aux parents." };
  const { error } = await admin.from("minor_links").update({ expires_at: new Date(nouvelle).toISOString() }).eq("id", lien.id);
  if (error) return { error: "Lien non allongé." };
  rafraichir(access.dossier.projet_id);
  return { success: `Lien valable jusqu’au ${new Intl.DateTimeFormat("fr-FR", { dateStyle: "full", timeZone: "Europe/Paris" }).format(new Date(nouvelle))}. Les parents gardent le même lien.` };
}

// « ＋ Créer un enfant » : un enfant qui n'est passé par aucune annonce. Fiche + représentants + dossier d'un coup.
export async function creerEnfant(project: string, _prev: unknown, fd: FormData): Promise<Resultat & { enfant?: string }> {
  if (!/^[0-9a-f-]{36}$/i.test(project) || !hasSectionAccess(await getCurrentProfile(), "/mineurs") || await checkProjetAccess(project)) return { error: "Non autorisé." };
  const champ = (k: string) => String(fd.get(k) ?? "").trim();
  const prenom = champ("prenom"), nom = champ("nom"), birth = champ("date_naissance"), email = champ("email").toLowerCase();
  if (!prenom || !nom || prenom.length > 120 || nom.length > 120) return { error: "Prénom et nom obligatoires." };
  const age = ageOnDate(birth);
  if (age === null) return { error: "Date de naissance invalide." };
  if (age >= 18) return { error: "Cette personne est majeure : pas de dossier mineur." };
  // L'email de l'enfant est obligatoire : le dossier exige trois adresses différentes (enfant, représentant 1, représentant 2).
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Indique une adresse email pour l’enfant, différente de celles de ses représentants." };
  const admin = createAdminClient();
  const { data: creee, error } = await admin.from("figurants").insert({
    prenom, nom, date_naissance: birth, email: email || null, adresse: champ("adresse") || null, code_postal: champ("code_postal") || null, ville: champ("ville") || null,
    confirme: true, acces_compte: false, temporaire: true, temporaire_projet_id: project,
  }).select("id").single();
  if (error || !creee) return { error: error?.code === "23505" ? "Cet email est déjà utilisé par une autre fiche : cherche l’enfant dans la liste « Ajouter un enfant »." : "Création de la fiche impossible." };
  const parents = await saveGuardiansFromForm(creee.id, fd, birth, email);
  if (parents.error) { await admin.from("figurants").delete().eq("id", creee.id); return { error: parents.error }; }
  const { data: reglages } = await admin.from("minor_project_settings").select("tournage_debut,tournage_fin,commission_date").eq("projet_id", project).maybeSingle();
  const { error: dossier } = await admin.from("minor_dossiers").insert({ projet_id: project, figurant_id: creee.id, ...(reglages ?? {}) });
  if (dossier) return { error: "Fiche créée, mais le dossier n’a pas pu être ouvert : ajoute l’enfant depuis la liste." };
  rafraichir(project);
  return { success: `${prenom} ${nom} est créé·e, son dossier est ouvert.`, enfant: creee.id };
}
