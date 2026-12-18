import "server-only";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendPushToFigurant } from "@/lib/push/send";
import { sendEmail } from "@/lib/email/send";
import { getOwnerEmailCredentials, getProjetEmailCredentials } from "@/lib/projets/email";
import { checkProjetAccess, getCurrentProfile } from "@/lib/auth/session";
import type { FigurantMessageCategorie } from "./types";
import { equipeAgents } from "@/lib/agents/equipe";
import { contactsReserves, voitProfilsSensibles } from "@/lib/figurants/sensibles";
import { citationMail, identifiantMailValide, sujetDeReponse } from "@/lib/email/reponse";
import { nomComplet } from "@/lib/noms";

// Si un email est fourni, le message part réellement (Gmail SMTP, boîte
// partagée) au lieu d'ouvrir le client mail de la personne qui clique — ainsi
// Loïc et les assistants envoient tous depuis la même adresse.
export const MESSAGE_COMEDIEN_AUTRE_EQUIPE =
  "Comédien·ne d'une autre équipe : ton compte ne peut pas lui écrire. Demande à un·e administrateur·rice de te rattacher à son équipe (Admin → Rattacher à mon équipe).";

export const MESSAGE_CONTACT_RESERVE =
  "Contact réservé : ce profil ne peut recevoir un message que de la direction de casting. Rien n'a été envoyé.";

export async function recordFigurantMessage(params: {
  figurantId: string;
  corps: string;
  categorie: FigurantMessageCategorie;
  bookingId?: string | null;
  email?: string | null;
  cc?: string | null;
  subject?: string;
  projetId?: string | null;
  attachments?: { filename: string; content: Buffer }[];
  html?: string;
  // Pièces jointes (PDF, photos) d'un modèle ou de la convocation : jointes au mail, en liens dans l'espace de la personne.
  pieceIds?: string[];
  // Réponse à un message reçu (son identifiant dans figurant_messages) : s'il est arrivé par mail, le nôtre part en
  // réponse à ce mail (même conversation), avec le sien recopié dessous. Arrivé autrement : mail ordinaire.
  enReponseA?: string | null;
}) {
  const actor = await getCurrentProfile();
  if (!actor) return { error: "Non autorisé." };
  if (typeof params.corps !== "string" || !params.corps.trim() || params.corps.length > 10000) return { error: "Message invalide." };
  const supabase = createAdminClient();
  let projetId = params.projetId ?? null;
  if (params.bookingId) {
    const { data: booking, error } = await supabase.from("bookings").select("projet_id, figurant_id").eq("id", params.bookingId).maybeSingle();
    if (error || !booking || booking.figurant_id !== params.figurantId || (projetId && projetId !== booking.projet_id)) return { error: "Booking introuvable." };
    projetId = booking.projet_id;
  }
  if (projetId) {
    const denied = await checkProjetAccess(projetId);
    if (denied) return { error: denied };
  }
  const scoped = await createServerSupabaseClient();
  const { data: person, error: personError } = await scoped.from("figurants").select("id, prenom, nom, email, agent_email, sensible").eq("id", params.figurantId).maybeSingle();
  if (personError) return { error: "Profil introuvable." };
  if (!person) {
    // Fiche cachée par les règles d'accès : le plus souvent un·e comédien·ne privé·e à une autre équipe (projet partagé).
    const { data: fiche } = await supabase.from("figurants").select("est_comedien").eq("id", params.figurantId).maybeSingle();
    return { error: fiche?.est_comedien ? MESSAGE_COMEDIEN_AUTRE_EQUIPE : "Profil introuvable." };
  }
  // Profil sensible : son email n'est pas sur la fiche. Un compte désigné le retrouve dans la table réservée, et le
  // mail part à cette adresse même si l'écran d'où il écrit ne la connaît pas. Un envoi qui vise seulement l'agent
  // reste tel quel. Sans aucun destinataire, on le dit au lieu de se taire : sans compte sur le site, un message sans
  // email n'arriverait jamais à la personne.
  let emailDemande = params.email ?? null;
  if (person.sensible) {
    const reserve = (await contactsReserves([person.id])).get(person.id)?.email?.trim().toLowerCase() || null;
    const sansDestinataire = !emailDemande && !params.cc;
    if (reserve) {
      person.email = reserve;
      if (sansDestinataire) emailDemande = reserve;
    } else if (sansDestinataire) {
      return { error: (await voitProfilsSensibles()) ? "Ce profil n'a pas d'email dans son contact réservé. Rien n'a été envoyé." : MESSAGE_CONTACT_RESERVE };
    }
  }
  // L'agent (et son assistant·e) ne sont en copie que des mails du Casting : jamais d'un envoi Booking (comédien·ne venu·e
  // en figuration, silhouette ou doublure), d'un essayage, d'une tenue… (rappel de Loïc, 09/12/2026).
  const casting = params.categorie === "casting";
  const agentEmail = casting ? person.agent_email?.trim().toLowerCase() || null : null;
  const allowed = new Set([person.email, agentEmail].filter(Boolean).map((x) => String(x).trim().toLowerCase()));
  const targets = [emailDemande, params.cc].filter(Boolean).flatMap(x => String(x).split(/[,;]/)).map(x => x.trim().toLowerCase()).filter(Boolean);
  if (targets.some(x => !allowed.has(x))) {
    return { error: casting ? "Le destinataire doit correspondre au profil ou à son agent." : "Ce message part à la personne seulement (l'agent n'est en copie que des mails du Casting)." };
  }
  // Assistant·e de l'agent (répertoire des agents DE L'ÉQUIPE qui envoie) : en copie avec l'agent, quand l'agent est
  // destinataire. Le répertoire d'une autre équipe n'est jamais lu.
  let assistants: string[] = [];
  if (agentEmail && targets.includes(agentEmail)) {
    const { lecture } = await equipeAgents(actor);
    const { data: fiches } = lecture.length
      ? await supabase.from("agents").select("assistant_email").in("equipe_id", lecture).ilike("email", agentEmail.replace(/[\\%_]/g, "\\$&"))
      : { data: [] as { assistant_email: string | null }[] };
    assistants = Array.from(new Set((fiches ?? []).map((a) => a.assistant_email?.trim().toLowerCase()).filter((x): x is string => !!x && !targets.includes(x))));
  }
  // Le mail auquel on répond : celui de cette personne seulement, reçu par mail, et pas d'un autre projet.
  let mailRecu: { id: string; sujet: string | null; corps: string; recuLe: string } | null = null;
  if (params.enReponseA) {
    const { data: recu } = await supabase
      .from("figurant_messages")
      .select("figurant_id, sender, sujet, corps, created_at, mail_message_id, projet_id")
      .eq("id", params.enReponseA)
      .maybeSingle();
    const memeProjet = !recu?.projet_id || !projetId || recu.projet_id === projetId;
    if (recu && recu.figurant_id === params.figurantId && recu.sender === "figurant" && memeProjet && identifiantMailValide(recu.mail_message_id)) {
      mailRecu = { id: recu.mail_message_id, sujet: recu.sujet, corps: recu.corps, recuLe: recu.created_at };
    }
  }
  // Modules chargés seulement s'il y a des fichiers à joindre (la plupart des messages n'en ont pas).
  const pieceIds = Array.from(new Set(params.pieceIds ?? []));
  const outilsPieces = pieceIds.length ? await Promise.all([import("@/lib/pieces/data"), import("@/lib/pieces/types"), import("@/lib/partage/data")]) : null;
  const demandees = outilsPieces ? await outilsPieces[0].piecesPourEnvoi(pieceIds, projetId) : { pieces: [] as { nom: string; chemin: string; taille: number; token: string }[], error: undefined };
  if (demandees.error) return { error: demandees.error };
  // Dans l'espace de la personne : le texte garde des liens (un message ne porte pas de fichier).
  const corpsEnregistre = outilsPieces ? outilsPieces[1].texteAvecLiens(params.corps, demandees.pieces, await outilsPieces[2].getSiteOrigin()) : params.corps;
  // Le message existe avant tout envoi : une panne DB ne déclenche pas d'email,
  // une panne SMTP ne détruit pas le message de l'espace candidat.
  // Identifiant du mail, gardé sur le message : une réponse envoyée depuis une autre adresse de la personne le cite
  // (« en réponse à »), et la relève la rattache quand même à elle.
  const idMail = emailDemande || params.cc ? `<${crypto.randomUUID()}@bookingextras.fr>` : null;
  const { error: insertError } = await supabase.from("figurant_messages").insert({
    figurant_id: params.figurantId, booking_id: params.bookingId ?? null,
    projet_id: projetId, sender: "staff", envoye_par: actor.id,
    corps: corpsEnregistre, categorie: params.categorie,
    mail_message_id: idMail,
  });
  if (insertError) return { error: "Enregistrement du message impossible. Aucun envoi effectué." };
  try {
    await sendPushToFigurant(params.figurantId, {
      title: "Booking Extras — Vous avez un message",
      body: "Vous avez un nouveau message, merci de vous connecter pour en prendre connaissance.", url: "/compte",
    });
  } catch {
    return { error: "Message enregistré ; notification impossible et email non envoyé. Vérifie avant de réessayer.", messageEnregistre: true };
  }
  const to = emailDemande || params.cc;
  if (to) {
    let credentials;
    try {
      credentials = projetId ? await getProjetEmailCredentials(supabase, projetId) : await getOwnerEmailCredentials(supabase, actor.id);
    } catch {
      return { error: "Message enregistré ; configuration email inaccessible, aucun email envoyé.", messageEnregistre: true };
    }
    if (credentials.error) return { error: "Message enregistré ; " + credentials.error, messageEnregistre: true };
    let sent;
    try {
      // Mail : fichiers joints directement ; trop lourds ensemble, ils partent en liens.
      const jointes = outilsPieces ? await outilsPieces[0].chargerPourEmail(demandees.pieces) : {};
      if (jointes.error) return { error: "Message enregistré ; " + jointes.error + " Aucun email envoyé.", messageEnregistre: true };
      const corpsSeul = jointes.enLiens ? corpsEnregistre : params.corps;
      const corpsMail = mailRecu ? `${corpsSeul}\n\n${citationMail(mailRecu.corps, nomComplet(person), mailRecu.recuLe)}` : corpsSeul;
      const sujet = mailRecu ? sujetDeReponse(mailRecu.sujet, params.subject ?? "Booking Extras") : (params.subject ?? "Booking Extras");
      sent = await sendEmail(to, sujet, corpsMail, credentials.credentials, {
        inReplyTo: mailRecu?.id,
        messageId: idMail ?? undefined,
        cc: [emailDemande ? params.cc : null, ...assistants].filter(Boolean).join(", ") || undefined,
        attachments: [...(params.attachments ?? []), ...(jointes.attachments ?? [])],
        html: params.html,
      });
    } catch {
      return { error: "Message enregistré ; statut de l’email inconnu. Vérifie avant de réessayer.", messageEnregistre: true };
    }
    if (sent.error) return { error: "Message enregistré ; email non envoyé : " + sent.error, messageEnregistre: true };
  }
  // Les fichiers restent disponibles 3 semaines après ce dernier envoi.
  if (outilsPieces) await outilsPieces[0].prolongerPieces(pieceIds);
  return {};
}
