"use server";

// « M'envoyer un essai » (31/12/2026) : le mail d'un envoi groupé, tel que le recevra la personne montrée, envoyé à soi
// seulement. Rien n'est noté dans les échanges ni dans le suivi, et aucun profil ne reçoit quoi que ce soit.
import { createAdminClient } from "@/lib/supabase/admin";
import { checkProjetAccess, getCurrentProfile } from "@/lib/auth/session";
import { getOwnerEmailCredentials, getProjetEmailCredentials } from "@/lib/projets/email";
import { sendEmail } from "@/lib/email/send";
import { chargerPourEmail, piecesPourEnvoi } from "@/lib/pieces/data";
import { texteAvecLiens } from "@/lib/pieces/types";
import { getSiteOrigin } from "@/lib/partage/data";

export async function envoyerEssai(params: {
  projetId: string | null;
  sujet: string;
  corps: string;
  html?: string;
  pieceIds?: string[];
  // Rôle du Casting : son PDF part avec le message, comme dans le vrai envoi.
  roleId?: string;
}): Promise<{ error?: string; email?: string }> {
  const profile = await getCurrentProfile();
  if (!profile) return { error: "Reconnecte-toi pour envoyer un essai." };
  // L'adresse n'est jamais choisie par l'écran : c'est celle du compte connecté.
  const email = profile.email?.trim();
  if (!email) return { error: "Ton compte n'a pas d'adresse mail : ajoute-la dans Mon compte." };
  if (typeof params.corps !== "string" || !params.corps.trim() || params.corps.length > 10000) return { error: "Le message est vide ou trop long." };
  if (params.projetId) {
    const refus = await checkProjetAccess(params.projetId);
    if (refus) return { error: refus };
  }
  const supabase = createAdminClient();
  const attachments: { filename: string; content: Buffer }[] = [];
  if (params.roleId) {
    const { data: role } = await supabase
      .from("casting_roles")
      .select("projet_id, pdf_storage_path, pdf_filename")
      .eq("id", params.roleId)
      .maybeSingle<{ projet_id: string; pdf_storage_path: string | null; pdf_filename: string | null }>();
    if (!role || role.projet_id !== params.projetId) return { error: "Rôle introuvable." };
    if (role.pdf_storage_path) {
      const { data: fichier } = await supabase.storage.from("casting-role-documents").download(role.pdf_storage_path);
      if (!fichier) return { error: "Le PDF du rôle n'a pas pu être joint." };
      attachments.push({ filename: role.pdf_filename || "document.pdf", content: Buffer.from(await fichier.arrayBuffer()) });
    }
  }
  const { pieces, error } = await piecesPourEnvoi(Array.from(new Set(params.pieceIds ?? [])), params.projetId);
  if (error) return { error };
  const jointes = await chargerPourEmail(pieces);
  if (jointes.error) return { error: jointes.error };
  const corps = jointes.enLiens ? texteAvecLiens(params.corps, pieces, await getSiteOrigin()) : params.corps;

  try {
    // La même boîte que le vrai envoi : l'essai dit aussi si elle fonctionne.
    const boite = params.projetId ? await getProjetEmailCredentials(supabase, params.projetId) : await getOwnerEmailCredentials(supabase, profile.id);
    if (boite.error) return { error: boite.error };
    const envoi = await sendEmail(email, `[Essai] ${params.sujet.trim() || "Booking Extras"}`, corps, boite.credentials, {
      attachments: [...attachments, ...(jointes.attachments ?? [])],
      html: params.html,
    });
    return envoi.error ? { error: envoi.error } : { email };
  } catch {
    return { error: "L'essai n'est pas parti : réessaie dans un instant." };
  }
}
