import "server-only";
import { communicationsDesactivees } from "@/lib/communications-test";
import nodemailer from "nodemailer";

// Un transporteur par adresse d'expédition — la globale par défaut, plus une
// par projet ayant configuré sa propre boîte Gmail (voir projets/email.ts).
const transporters = new Map<string, ReturnType<typeof nodemailer.createTransport>>();

// COM-01 (30/10/2026) : en mode test, les emails peuvent être CAPTURÉS par une boîte locale (Mailpit, fournie par
// `supabase start`) au lieu d'être jetés, pour relire leur contenu sans aucun secret de production. N'accepte qu'un
// hôte local ou privé : impossible d'envoyer vers un vrai serveur depuis le mode test.
function transporteurCapture(user?: string | null) {
  const url = process.env.BOOKING_TEST_SMTP_URL;
  if (!url) return null;
  let host: string;
  try { host = new URL(url).hostname; } catch { return null; }
  if (!/^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|192\.168\.\d+\.\d+)$/.test(host)) return null;
  const cached = transporters.get(`capture\u0000${url}`);
  const transporter = cached ?? nodemailer.createTransport({ url, ignoreTLS: true, connectionTimeout: 5_000 });
  transporters.set(`capture\u0000${url}`, transporter);
  return { transporter, user: user || process.env.GMAIL_SMTP_USER || "booking-test@example.test", host: null as string | null };
}

function getTransporter(user?: string | null, pass?: string | null, host?: string | null, port?: number | null) {
  if (communicationsDesactivees()) return transporteurCapture(user);
  const resolvedUser = user || process.env.GMAIL_SMTP_USER;
  const resolvedPass = pass || process.env.GMAIL_SMTP_APP_PASSWORD;
  if (!resolvedUser || !resolvedPass) return null;

  // Clé = adresse + mot de passe : après un changement de mot de passe, une
  // fonction encore « chaude » ne doit pas réutiliser l'ancien.
  const cle = `${resolvedUser}\u0000${resolvedPass}\u0000${host ?? ""}\u0000${port ?? ""}`;
  const cached = transporters.get(cle);
  if (cached) return { transporter: cached, user: resolvedUser, host: host ?? null };

  // Hôte donné (ex. boîte du nom de domaine chez Gandi : mail.gandi.net) : SMTP standard, sécurisé sur le port 465.
  // Sans hôte : Gmail, comme avant.
  const reglages = host
    ? { host, port: port ?? 465, secure: (port ?? 465) === 465 }
    : { service: "gmail" };
  const transporter = nodemailer.createTransport({
    ...reglages,
    auth: { user: resolvedUser, pass: resolvedPass },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
  transporters.set(cle, transporter);
  return { transporter, user: resolvedUser, host: host ?? null };
}

export async function sendEmail(
  to: string,
  subject: string,
  text: string,
  credentials?: { user: string; pass: string; host?: string | null; port?: number | null } | null,
  options?: {
    cc?: string | null;
    attachments?: { filename: string; content: Buffer }[];
    html?: string;
    // Réponse à un mail reçu : son identifiant, pour que la messagerie range les deux dans la même conversation.
    inReplyTo?: string;
    // Identifiant choisi par le site (gardé sur le message) : une réponse depuis une autre adresse le cite, ce qui
    // permet de la rattacher quand même à la bonne personne.
    messageId?: string;
  }
): Promise<{ error?: string }> {
  // Essai local avec une vraie boîte : BOOKING_MAIL_SEULEMENT_A limite les envois à ces adresses (séparées par des
  // virgules). Tout autre destinataire est refusé avant même de contacter le serveur de messagerie.
  const seulement = (process.env.BOOKING_MAIL_SEULEMENT_A ?? "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
  if (seulement.length) {
    const tous = [to, options?.cc ?? ""].join(",").split(/[,;]/).map((x) => x.trim().toLowerCase()).filter(Boolean);
    if (tous.some((x) => !seulement.includes(x))) return { error: "Envoi bloqué : ce site d'essai n'écrit qu'à l'adresse de test." };
  }
  const resolved = getTransporter(credentials?.user, credentials?.pass, credentials?.host, credentials?.port);
  if (!resolved) return { error: "Envoi automatique non configuré." };

  try {
    const info = await resolved.transporter.sendMail({
      from: resolved.user,
      to,
      cc: options?.cc || undefined,
      subject,
      text,
      html: options?.html,
      attachments: options?.attachments,
      ...(options?.inReplyTo ? { inReplyTo: options.inReplyTo, references: [options.inReplyTo] } : {}),
      ...(options?.messageId ? { messageId: options.messageId } : {}),
    });
    // Journal des envois (sans adresse de destinataire) : la réponse du serveur de messagerie permet de savoir si le
    // message a vraiment été accepté, et par quelle boîte.
    const acceptes = Array.isArray(info?.accepted) ? info.accepted.length : 0;
    const refuses = Array.isArray(info?.rejected) ? info.rejected.length : 0;
    console.info(`[sendEmail] depuis ${resolved.user} : ${acceptes} accepté(s), ${refuses} refusé(s) — ${String(info?.response ?? "").slice(0, 120)}`);
    // Aucun destinataire accepté : ce n'est pas un envoi réussi, même si le serveur n'a pas levé d'erreur.
    if (acceptes === 0 && refuses > 0) return { error: "Le serveur de messagerie a refusé l'adresse du destinataire." };
    return {};
  } catch (error) {
    console.error(`[sendEmail] échec depuis ${resolved.user} :`, error instanceof Error ? error.message : error);
    return { error: messageErreurSmtp(error, resolved.user, resolved.host) };
  }
}

// Gmail refuse l'identification (535 / 534) : mot de passe d'application
// faux, révoqué (changement du mot de passe Google) ou validation en 2
// étapes désactivée.
function messageErreurSmtp(error: unknown, user: string, host?: string | null) {
  const e = error as { code?: string; responseCode?: number; message?: string } | null;
  if (host && (e?.code === "EAUTH" || e?.responseCode === 535 || e?.responseCode === 534)) {
    return `Le serveur de messagerie ${host} refuse la connexion à ${user} : identifiant ou mot de passe faux.`;
  }
  if (e?.code === "EAUTH" || e?.responseCode === 535 || e?.responseCode === 534) {
    return `Gmail refuse la connexion à ${user} : le mot de passe d'application est faux ou a été révoqué. Crée-en un nouveau sur myaccount.google.com/apppasswords et enregistre-le dans les réglages d'envoi.`;
  }
  return e?.message ?? "Erreur d'envoi.";
}

// Vérifie la connexion à la boîte (sans rien envoyer).
export async function verifierBoiteEnvoi(credentials?: { user: string; pass: string; host?: string | null; port?: number | null } | null): Promise<{ user?: string; error?: string }> {
  const resolved = getTransporter(credentials?.user, credentials?.pass, credentials?.host, credentials?.port);
  if (!resolved) return { error: "Aucune boîte d'envoi configurée." };
  try {
    await resolved.transporter.verify();
    return { user: resolved.user };
  } catch (error) {
    console.error(`[verifierBoiteEnvoi] échec pour ${resolved.user} :`, error instanceof Error ? error.message : error);
    return { user: resolved.user, error: messageErreurSmtp(error, resolved.user, resolved.host) };
  }
}
