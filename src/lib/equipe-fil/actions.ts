"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getCurrentProfile, getAccessibleProjetIds, idsOrNone, type CurrentProfile } from "@/lib/auth/session";
import { equipesModeles } from "@/lib/templates/equipe";
import { getCurrentProjetId } from "@/lib/projet-context";
import { nomComplet } from "@/lib/noms";
import {
  FIL_GENERAL,
  SAISIE_VISIBLE_MS,
  TEXTE_MAX,
  TYPES_PIECE,
  VOCAL_MAX_S,
  apercuMessage,
  cheminPieceValide,
  estReaction,
  grouperEnvois,
  regrouperReactions,
  lienNotification,
  sectionEnvoi,
  sectionNotification,
  texteEnvoi,
  type EtatEquipe,
  type FilLuEquipe,
  type GenrePiece,
  type SectionActivite,
  type LigneActivite,
  type MailEquipe,
} from "./activite";
import { RAPPEL_MAX, echeancePropre, pageLienPropre, type MembreEquipe, type RappelEquipe } from "./rappels";

// Fenêtre d'équipe (11/12/2026, demande de Loïc) : chat interne — un fil « Général » pour l'équipe, un fil par projet —
// et tableau d'activité du Casting et du Booking. Tout passe par le serveur, qui vérifie l'accès au fil demandé.
// Aucune de ces actions ne revalide de page : elles ne changent rien de ce que les pages affichent.

type Admin = ReturnType<typeof createAdminClient>;
type Projet = { id: string; nom: string };
type Contexte = { profile: CurrentProfile; supabase: Admin; projets: Projet[]; equipeId: string };

const ANCIENNETE_MAX_MS = 30 * 24 * 3600 * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// La personne connectée, son équipe et les projets dont elle voit le fil (les mêmes que dans ses listes).
async function contexte(): Promise<Contexte | null> {
  const profile = await getCurrentProfile();
  if (!profile) return null;
  const supabase = createAdminClient();
  const accessibleIds = await getAccessibleProjetIds(profile);
  let q = supabase.from("projets").select("id, nom").eq("archive", false).order("nom");
  if (accessibleIds !== null) q = q.in("id", idsOrNone(accessibleIds));
  // Équipe du fil « Général » : la même clé que pour les modèles de messages — celle de la cheffe, et pour un·e
  // assistant·e celle de la cheffe qui l'a invité·e (la première, si elle travaille pour plusieurs).
  const [{ data: projets }, equipes] = await Promise.all([q.returns<Projet[]>(), equipesModeles(profile)]);
  return { profile, supabase, projets: projets ?? [], equipeId: equipes.ecriture ?? profile.id };
}

// Le fil existe-t-il pour cette personne ? « general », ou un projet de ses listes.
function filPermis(ctx: Contexte, cle: string): boolean {
  return cle === FIL_GENERAL || (UUID.test(cle) && ctx.projets.some((p) => p.id === cle));
}

async function marquerVu(ctx: Contexte, cle: string) {
  const vu_at = new Date().toISOString();
  const lignes = [{ profile_id: ctx.profile.id, cle, vu_at }];
  // Fil « Général » : « chat:general » ne dit pas de quelle équipe il s'agit. Un second repère, propre à l'équipe,
  // sert au « Vu par » (les fils de projet portent déjà l'identifiant du projet).
  if (cle === `chat:${FIL_GENERAL}`) lignes.push({ profile_id: ctx.profile.id, cle: repereVu(ctx, FIL_GENERAL), vu_at });
  await ctx.supabase.from("equipe_vues").upsert(lignes);
}

// Repère « discussion ouverte » d'un fil, tel que le lit le « Vu par ».
const repereVu = (ctx: Contexte, cle: string) => (cle === FIL_GENERAL ? `vu:equipe:${ctx.equipeId}` : `chat:${cle}`);

async function vues(ctx: Contexte): Promise<Map<string, string>> {
  const { data } = await ctx.supabase.from("equipe_vues").select("cle, vu_at").eq("profile_id", ctx.profile.id);
  return new Map((data ?? []).map((v) => [v.cle as string, v.vu_at as string]));
}

async function nomsDesProfils(supabase: Admin, ids: (string | null)[]): Promise<Map<string, string>> {
  const uniques = [...new Set(ids.filter((x): x is string => !!x))];
  if (uniques.length === 0) return new Map();
  const { data } = await supabase.from("profiles").select("id, prenom, nom, email").in("id", uniques);
  return new Map((data ?? []).map((p) => [p.id as string, nomComplet(p) || (p.email as string | null) || "Membre de l'équipe"]));
}

// Photos de profil (les « petites têtes » de la discussion) : mêmes adresses publiques que sur la page Équipe.
async function photosDesProfils(supabase: Admin, ids: (string | null)[]): Promise<Map<string, string>> {
  const uniques = [...new Set(ids.filter((x): x is string => !!x))];
  if (uniques.length === 0) return new Map();
  const { data } = await supabase.from("profiles").select("id, avatar_storage_path").in("id", uniques).not("avatar_storage_path", "is", null);
  return new Map(
    (data ?? []).map((p) => [p.id as string, supabase.storage.from("profile-avatars").getPublicUrl(p.avatar_storage_path as string).data.publicUrl])
  );
}

// État léger, demandé à intervalles réguliers : fils, nombre de messages non lus, dernier message reçu, demandes
// confiées à la personne.
export async function etatEquipe(): Promise<EtatEquipe | null> {
  const ctx = await contexte();
  if (!ctx) return null;
  const { supabase, profile, projets, equipeId } = ctx;
  const depuis = new Date(Date.now() - ANCIENNETE_MAX_MS).toISOString();
  const projetIds = projets.map((p) => p.id);
  const filtreFils = projetIds.length > 0 ? `equipe_id.eq.${equipeId},projet_id.in.(${projetIds.join(",")})` : `equipe_id.eq.${equipeId}`;
  const [vu, { data: recents }, projetCourant, { data: confies }] = await Promise.all([
    vues(ctx),
    supabase
      .from("equipe_messages")
      .select("id, equipe_id, projet_id, auteur_id, texte, piece_genre, created_at")
      .or(filtreFils)
      .gte("created_at", depuis)
      .order("created_at", { ascending: false })
      .limit(300)
      .returns<{ id: string; equipe_id: string | null; projet_id: string | null; auteur_id: string | null; texte: string; piece_genre: GenrePiece | null; created_at: string }[]>(),
    getCurrentProjetId(),
    supabase
      .from("equipe_rappels")
      .select("id, equipe_id, projet_id, cree_par, texte, created_at")
      .eq("assigne_a", profile.id)
      .is("fait_at", null)
      .or(filtreFils)
      .order("created_at", { ascending: false })
      .limit(200)
      .returns<{ id: string; equipe_id: string | null; projet_id: string | null; cree_par: string | null; texte: string; created_at: string }[]>(),
  ]);
  const nonLus = new Map<string, number>();
  let dernier: { cle: string; id: string; auteurId: string | null; texte: string } | null = null;
  for (const m of recents ?? []) {
    if (m.auteur_id === profile.id) continue;
    const cle = m.projet_id ?? FIL_GENERAL;
    const vuLe = vu.get(`chat:${cle}`);
    if (vuLe && m.created_at <= vuLe) continue;
    nonLus.set(cle, (nonLus.get(cle) ?? 0) + 1);
    if (!dernier) dernier = { cle, id: m.id, auteurId: m.auteur_id, texte: apercuMessage(m.texte, m.piece_genre) };
  }
  // Demande confiée par quelqu'un d'autre depuis la dernière visite de l'onglet Rappels.
  const rappelsVus = vu.get("rappels");
  const nouveau = (confies ?? []).find((r) => r.cree_par !== profile.id && (!rappelsVus || r.created_at > rappelsVus)) ?? null;
  const noms = await nomsDesProfils(supabase, [dernier?.auteurId ?? null, nouveau?.cree_par ?? null]);

  return {
    moi: profile.id,
    fils: [
      { cle: FIL_GENERAL, nom: "Général", nonLus: nonLus.get(FIL_GENERAL) ?? 0 },
      ...projets.map((p) => ({ cle: p.id, nom: p.nom, nonLus: nonLus.get(p.id) ?? 0 })),
    ],
    projetCourant: projetCourant && projetIds.includes(projetCourant) ? projetCourant : null,
    dernier: dernier ? { cle: dernier.cle, id: dernier.id, auteur: (dernier.auteurId && noms.get(dernier.auteurId)) || "Quelqu'un de l'équipe", texte: dernier.texte.slice(0, 140) } : null,
    rappelsPourMoi: (confies ?? []).length,
    rappelNouveau: nouveau
      ? { cle: nouveau.projet_id ?? FIL_GENERAL, id: nouveau.id, de: (nouveau.cree_par && noms.get(nouveau.cree_par)) || "Quelqu'un de l'équipe", texte: nouveau.texte.slice(0, 140) }
      : null,
  };
}

// Nom du fil dans `equipe_saisie` : le fil Général dépend de l'équipe, celui d'un projet du projet.
const filSaisie = (ctx: Contexte, cle: string) => (cle === FIL_GENERAL ? `equipe:${ctx.equipeId}` : `projet:${cle}`);

// Les 80 derniers messages d'un fil, du plus ancien au plus récent, avec leurs réactions et les personnes en train
// d'y écrire. Les lire les marque comme vus. L'accès au fil est vérifié par l'appelant.
async function lireFilPermis(ctx: Contexte, cle: string): Promise<FilLuEquipe> {
  let q = ctx.supabase
    .from("equipe_messages")
    .select("id, auteur_id, texte, piece_genre, piece_duree_s, created_at")
    .order("created_at", { ascending: false })
    .limit(80);
  q = cle === FIL_GENERAL ? q.eq("equipe_id", ctx.equipeId) : q.eq("projet_id", cle);
  const { data, error } = await q.returns<
    { id: string; auteur_id: string | null; texte: string; piece_genre: GenrePiece | null; piece_duree_s: number | null; created_at: string }[]
  >();
  if (error) return { error: "Messages impossibles à lire, réessaie.", messages: [], ecrivent: [] };
  const ids = (data ?? []).map((m) => m.id);
  // « Vu par » : les collègues qui ont ouvert cette discussion depuis mon dernier message (data va du plus récent au
  // plus ancien : le premier trouvé est le dernier envoyé).
  const mien = (data ?? []).find((m) => m.auteur_id === ctx.profile.id) ?? null;
  const [{ data: reactions }, { data: saisies }, { data: lectures }] = await Promise.all([
    ids.length > 0
      ? ctx.supabase
          .from("equipe_reactions")
          .select("message_id, profile_id, emoji")
          .in("message_id", ids)
          .order("created_at")
          .returns<{ message_id: string; profile_id: string; emoji: string }[]>()
      : Promise.resolve({ data: [] as { message_id: string; profile_id: string; emoji: string }[] }),
    ctx.supabase
      .from("equipe_saisie")
      .select("profile_id")
      .eq("fil", filSaisie(ctx, cle))
      .neq("profile_id", ctx.profile.id)
      .gte("ecrit_at", new Date(Date.now() - SAISIE_VISIBLE_MS).toISOString())
      .order("ecrit_at")
      .returns<{ profile_id: string }[]>(),
    mien
      ? ctx.supabase
          .from("equipe_vues")
          .select("profile_id")
          .eq("cle", repereVu(ctx, cle))
          .neq("profile_id", ctx.profile.id)
          .gte("vu_at", mien.created_at)
          .order("vu_at")
          .returns<{ profile_id: string }[]>()
      : Promise.resolve({ data: [] as { profile_id: string }[] }),
  ]);
  const auteurs = (data ?? []).map((m) => m.auteur_id);
  const [noms, photos] = await Promise.all([
    nomsDesProfils(ctx.supabase, [...auteurs, ...(reactions ?? []).map((r) => r.profile_id), ...(saisies ?? []).map((x) => x.profile_id), ...(lectures ?? []).map((x) => x.profile_id)]),
    photosDesProfils(ctx.supabase, auteurs),
  ]);
  const parMessage = regrouperReactions(reactions ?? [], ctx.profile.id, noms);
  await marquerVu(ctx, `chat:${cle}`);
  return {
    messages: (data ?? []).reverse().map((m) => ({
      id: m.id,
      auteurId: m.auteur_id,
      auteur: (m.auteur_id && noms.get(m.auteur_id)) || "Ancien membre de l'équipe",
      photo: (m.auteur_id && photos.get(m.auteur_id)) || null,
      texte: m.texte,
      le: m.created_at,
      deMoi: m.auteur_id === ctx.profile.id,
      reactions: parMessage.get(m.id) ?? [],
      piece: m.piece_genre ? { genre: m.piece_genre, duree: m.piece_duree_s } : null,
    })),
    ecrivent: (saisies ?? []).map((x) => noms.get(x.profile_id) ?? "Quelqu'un de l'équipe"),
    vuPar: mien ? { id: mien.id, noms: (lectures ?? []).map((x) => noms.get(x.profile_id) ?? "Quelqu'un de l'équipe") } : null,
  };
}

export async function lireFil(cle: string): Promise<FilLuEquipe> {
  const ctx = await contexte();
  if (!ctx) return { error: "Non autorisé.", messages: [], ecrivent: [] };
  if (!filPermis(ctx, cle)) return { error: "Fil introuvable.", messages: [], ecrivent: [] };
  return lireFilPermis(ctx, cle);
}

const BUCKET_PIECES_EQUIPE = "equipe-pieces";
// Dossier d'un fil dans l'espace de stockage : celui de l'équipe pour le fil Général, celui du projet sinon.
const dossierPieces = (ctx: Contexte, cle: string) => (cle === FIL_GENERAL ? `equipe-${ctx.equipeId}` : `projet-${cle}`);

// Prépare l'envoi d'un vocal ou d'une image : le navigateur dépose ensuite le fichier directement dans l'espace de
// stockage, avec cette adresse signée (il ne passe pas par le serveur du site).
export async function preparerPieceEquipe(
  cle: string,
  type: string
): Promise<{ error?: string; bucket?: string; path?: string; token?: string; genre?: GenrePiece }> {
  const ctx = await contexte();
  if (!ctx) return { error: "Non autorisé." };
  if (typeof cle !== "string" || !filPermis(ctx, cle)) return { error: "Fil introuvable." };
  const sorte = typeof type === "string" ? TYPES_PIECE[type] : undefined;
  if (!sorte) return { error: "Ce type de fichier n'est pas accepté (vocal, GIF, PNG, JPEG ou WebP)." };
  const path = `${dossierPieces(ctx, cle)}/${ctx.profile.id}/${crypto.randomUUID()}.${sorte.ext}`;
  const { data, error } = await ctx.supabase.storage.from(BUCKET_PIECES_EQUIPE).createSignedUploadUrl(path);
  if (error || !data) return { error: "Impossible de préparer l'envoi. Réessaie." };
  return { bucket: BUCKET_PIECES_EQUIPE, path: data.path, token: data.token, genre: sorte.genre };
}

// Envoie un message (texte, vocal ou image) et rend le fil à jour dans la même réponse (un seul aller-retour).
export async function envoyerMessageEquipe(
  cle: string,
  texte: string,
  piece?: { chemin: string; genre: GenrePiece; duree?: number }
): Promise<{ error?: string; fil?: FilLuEquipe }> {
  const ctx = await contexte();
  if (!ctx) return { error: "Non autorisé." };
  if (!filPermis(ctx, cle)) return { error: "Fil introuvable." };
  const propre = typeof texte === "string" ? texte.trim() : "";
  if (!propre && !piece) return { error: "Message vide." };
  if (propre.length > TEXTE_MAX) return { error: `Message trop long (${TEXTE_MAX} caractères au plus).` };
  let jointe: { piece_chemin: string; piece_genre: GenrePiece; piece_duree_s: number | null } | null = null;
  if (piece) {
    const genre = piece.genre === "vocal" || piece.genre === "image" ? piece.genre : null;
    if (!genre || !cheminPieceValide(piece.chemin, dossierPieces(ctx, cle), ctx.profile.id, genre)) return { error: "Fichier non autorisé." };
    const { error: absent } = await ctx.supabase.storage.from(BUCKET_PIECES_EQUIPE).info(piece.chemin);
    if (absent) return { error: "Le fichier n'a pas été retrouvé dans le stockage. Réessaie." };
    const duree = typeof piece.duree === "number" && Number.isFinite(piece.duree) ? Math.min(VOCAL_MAX_S, Math.max(1, Math.round(piece.duree))) : null;
    jointe = { piece_chemin: piece.chemin, piece_genre: genre, piece_duree_s: genre === "vocal" ? duree : null };
  }
  const { error } = await ctx.supabase.from("equipe_messages").insert({
    equipe_id: cle === FIL_GENERAL ? ctx.equipeId : null,
    projet_id: cle === FIL_GENERAL ? null : cle,
    auteur_id: ctx.profile.id,
    texte: propre,
    ...(jointe ?? {}),
  });
  if (error) return { error: "Message non enregistré, réessaie." };
  // Le message est parti : la personne n'est plus « en train d'écrire ».
  await ctx.supabase.from("equipe_saisie").delete().eq("profile_id", ctx.profile.id);
  const fil = await lireFilPermis(ctx, cle);
  return fil.error ? {} : { fil };
}

// Adresse signée (une heure) de la pièce d'un message, pour une personne qui voit son fil. null sinon.
export async function adressePieceEquipe(messageId: string): Promise<string | null> {
  const ctx = await contexte();
  if (!ctx || typeof messageId !== "string" || !UUID.test(messageId)) return null;
  const { data: message } = await ctx.supabase
    .from("equipe_messages")
    .select("equipe_id, projet_id, piece_chemin")
    .eq("id", messageId)
    .maybeSingle<{ equipe_id: string | null; projet_id: string | null; piece_chemin: string | null }>();
  if (!message?.piece_chemin) return null;
  const permis = message.projet_id ? filPermis(ctx, message.projet_id) : message.equipe_id === ctx.equipeId;
  if (!permis) return null;
  const { data } = await ctx.supabase.storage.from(BUCKET_PIECES_EQUIPE).createSignedUrl(message.piece_chemin, 3600);
  return data?.signedUrl ?? null;
}

// « En train d'écrire » : signalé par le navigateur pendant la frappe (au plus toutes les 2,5 secondes).
export async function signalerSaisie(cle: string): Promise<{ ok: boolean }> {
  const ctx = await contexte();
  if (!ctx || typeof cle !== "string" || !filPermis(ctx, cle)) return { ok: false };
  const { error } = await ctx.supabase
    .from("equipe_saisie")
    .upsert({ profile_id: ctx.profile.id, fil: filSaisie(ctx, cle), ecrit_at: new Date().toISOString() });
  return { ok: !error };
}

// Pose ou retire ma réaction sur un message d'un fil que je vois.
export async function reagirMessage(messageId: string, emoji: string): Promise<{ error?: string }> {
  const ctx = await contexte();
  if (!ctx) return { error: "Non autorisé." };
  if (typeof messageId !== "string" || !UUID.test(messageId) || !estReaction(emoji)) return { error: "Réaction invalide." };
  const { data: message } = await ctx.supabase
    .from("equipe_messages")
    .select("id, equipe_id, projet_id")
    .eq("id", messageId)
    .maybeSingle<{ id: string; equipe_id: string | null; projet_id: string | null }>();
  const permis = !!message && (message.projet_id ? filPermis(ctx, message.projet_id) : message.equipe_id === ctx.equipeId);
  if (!message || !permis) return { error: "Message introuvable." };
  const moi = { message_id: message.id, profile_id: ctx.profile.id, emoji };
  const { data: retirees, error: retraitError } = await ctx.supabase.from("equipe_reactions").delete().match(moi).select("message_id");
  if (retraitError) return { error: "Réaction non enregistrée, réessaie." };
  if ((retirees ?? []).length > 0) return {};
  const { error } = await ctx.supabase.from("equipe_reactions").insert(moi);
  // 23505 : la même réaction vient d'être posée depuis un autre onglet — elle y est, c'est ce qu'on voulait.
  return error && error.code !== "23505" ? { error: "Réaction non enregistrée, réessaie." } : {};
}

const estSection = (x: unknown): x is SectionActivite => x === "casting" || x === "booking";

// Bouton « 🕘 Activité » des bandeaux de titre : y a-t-il, sur ce projet et dans cette section, quelque chose de plus
// récent que la dernière consultation, fait par quelqu'un d'autre ?
export async function activiteNouvelle(cle: string, section: SectionActivite): Promise<boolean> {
  const ctx = await contexte();
  if (!ctx || !filPermis(ctx, cle) || !estSection(section)) return false;
  const { supabase, profile } = ctx;
  const ids = cle === FIL_GENERAL ? ctx.projets.map((p) => p.id) : [cle];
  if (ids.length === 0) return false;
  const vuLe = (await vues(ctx)).get(`activite:${section}:${cle}`) ?? new Date(Date.now() - ANCIENNETE_MAX_MS).toISOString();
  let envois = supabase.from("figurant_messages").select("id").eq("sender", "staff").in("projet_id", ids)
    .gt("created_at", vuLe).or(`envoye_par.is.null,envoye_par.neq.${profile.id}`);
  envois = section === "casting" ? envois.eq("categorie", "casting") : envois.neq("categorie", "casting");
  const [{ data: n }, { data: m }] = await Promise.all([
    supabase.from("notifications").select("type, lien").in("projet_id", ids).gt("created_at", vuLe).order("created_at", { ascending: false }).limit(50)
      .returns<{ type: string; lien: string | null }[]>(),
    envois.limit(1),
  ]);
  return (m?.length ?? 0) > 0 || (n ?? []).some((x) => sectionNotification(x.type, x.lien) === section);
}

// Tableau d'activité d'un projet (ou de tous ses projets, pour le fil « Général ») : ce que l'équipe a envoyé — lu dans
// l'historique des messages aux profils, sans double saisie — et ce qui est arrivé de l'extérieur (self-tapes,
// candidatures, réponses, avis sur les liens partagés), lu dans les notifications. Une section à la fois : dans
// Bookings on ne voit que le Booking, dans le Casting que le Casting (11/12/2026, Loïc). Le consulter le marque comme vu.
export async function lireActivite(cle: string, section: SectionActivite): Promise<{ error?: string; lignes: LigneActivite[] }> {
  const ctx = await contexte();
  if (!ctx) return { error: "Non autorisé.", lignes: [] };
  if (!filPermis(ctx, cle) || !estSection(section)) return { error: "Projet introuvable.", lignes: [] };
  const { supabase, profile, projets } = ctx;
  const ids = cle === FIL_GENERAL ? projets.map((p) => p.id) : [cle];
  if (ids.length === 0) return { lignes: [] };
  const depuis = new Date(Date.now() - ANCIENNETE_MAX_MS).toISOString();
  const [{ data: notifs, error: e1 }, { data: mails, error: e2 }] = await Promise.all([
    supabase.from("notifications").select("id, type, titre, lien, created_at, projet_id, figurant_id")
      .in("projet_id", ids).gte("created_at", depuis).order("created_at", { ascending: false }).limit(80)
      .returns<{ id: string; type: string; titre: string; lien: string | null; created_at: string; projet_id: string | null; figurant_id: string | null }[]>(),
    supabase.from("figurant_messages").select("id, figurant_id, categorie, sujet, created_at, envoye_par, projet_id")
      .eq("sender", "staff").in("projet_id", ids).gte("created_at", depuis).order("created_at", { ascending: false }).limit(600)
      .returns<MailEquipe[]>(),
  ]);
  if (e1 || e2) return { error: "Activité impossible à lire, réessaie.", lignes: [] };
  const groupes = grouperEnvois(mails ?? []).slice(0, 80);
  // Nom du destinataire d'un envoi à une seule personne : lu avec les droits de la personne connectée, pour ne jamais
  // nommer un profil que ses règles d'accès lui cachent.
  const seuls = [...new Set(groupes.filter((g) => g.figurantIds.length === 1).map((g) => g.figurantIds[0]))];
  const [auteurs, destinataires] = await Promise.all([
    nomsDesProfils(supabase, groupes.map((g) => g.auteurId)),
    seuls.length > 0
      ? (await createServerSupabaseClient()).from("figurants").select("id, prenom, nom").in("id", seuls)
          .then((r) => new Map((r.data ?? []).map((f) => [f.id as string, nomComplet(f)])))
      : new Map<string, string>(),
  ]);
  const nomProjet = new Map(projets.map((p) => [p.id, p.nom]));
  const plusieurs = ids.length > 1;
  const lignes: LigneActivite[] = [
    ...(notifs ?? []).map((n) => ({
      id: `notif-${n.id}`,
      le: n.created_at,
      section: sectionNotification(n.type, n.lien),
      texte: n.titre,
      lien: lienNotification(n),
      projet: plusieurs && n.projet_id ? nomProjet.get(n.projet_id) ?? null : null,
      deMoi: false,
    })),
    ...groupes.map((g) => ({
      id: g.id,
      le: g.le,
      section: sectionEnvoi(g.categorie),
      texte: texteEnvoi(g, g.auteurId ? auteurs.get(g.auteurId) ?? null : null, g.figurantIds.length === 1 ? destinataires.get(g.figurantIds[0]) ?? null : null),
      lien: null,
      projet: plusieurs ? nomProjet.get(g.projetId) ?? null : null,
      deMoi: g.auteurId === profile.id,
    })),
  ].filter((l) => l.section === section).sort((a, b) => b.le.localeCompare(a.le)).slice(0, 100);
  await marquerVu(ctx, `activite:${section}:${cle}`);
  return { lignes };
}

// ——— Rappels : des demandes confiées à quelqu'un, écrites depuis la page concernée, cochées une fois faites. ———

type LigneRappel = {
  id: string;
  equipe_id: string | null;
  projet_id: string | null;
  texte: string;
  cree_par: string | null;
  assigne_a: string | null;
  echeance: string | null;
  page_lien: string | null;
  page_nom: string | null;
  fait_at: string | null;
  fait_par: string | null;
  created_at: string;
};
const COLONNES_RAPPEL = "id, equipe_id, projet_id, texte, cree_par, assigne_a, echeance, page_lien, page_nom, fait_at, fait_par, created_at";

function filtreDesFils(ctx: Contexte): string {
  const ids = ctx.projets.map((p) => p.id);
  return ids.length > 0 ? `equipe_id.eq.${ctx.equipeId},projet_id.in.(${ids.join(",")})` : `equipe_id.eq.${ctx.equipeId}`;
}

// Le rappel est-il dans un fil que cette personne voit ?
function rappelPermis(ctx: Contexte, r: { equipe_id: string | null; projet_id: string | null }): boolean {
  return r.projet_id ? ctx.projets.some((p) => p.id === r.projet_id) : r.equipe_id === ctx.equipeId;
}

// Les personnes à qui une demande du fil peut être confiée : pour un projet, la cheffe du projet et ses membres ;
// pour « Général », les cheffes de l'équipe et les assistant·es dont c'est l'équipe. Toujours soi-même.
async function membresDuFil(ctx: Contexte, cle: string): Promise<MembreEquipe[]> {
  const { supabase, profile, equipeId } = ctx;
  const ids = new Set<string>([profile.id]);
  if (cle !== FIL_GENERAL) {
    const [{ data: projet }, { data: membres }] = await Promise.all([
      supabase.from("projets").select("owner_id").eq("id", cle).maybeSingle(),
      supabase.from("projet_membres").select("profile_id").eq("projet_id", cle),
    ]);
    if (projet?.owner_id) ids.add(projet.owner_id as string);
    for (const m of membres ?? []) ids.add(m.profile_id as string);
  } else {
    const { data: cheffes } = await supabase.from("profiles").select("id").eq("role", "chef").or(`comedien_pool_id.eq.${equipeId},id.eq.${equipeId}`)
      .returns<{ id: string }[]>();
    const idsCheffes = (cheffes ?? []).map((c) => c.id);
    for (const id of idsCheffes) ids.add(id);
    if (idsCheffes.length > 0) {
      // Assistant·es : leur équipe est celle de la première cheffe qui les a invité·es (même règle que `equipesModeles`).
      const { data: projetsEquipe } = await supabase.from("projets").select("id").in("owner_id", idsCheffes);
      const idsProjets = (projetsEquipe ?? []).map((p) => p.id as string);
      const { data: candidats } = idsProjets.length > 0
        ? await supabase.from("projet_membres").select("profile_id, profiles!inner(role)").in("projet_id", idsProjets).eq("profiles.role", "assistant")
        : { data: [] as { profile_id: string }[] };
      const assistants = [...new Set((candidats ?? []).map((c) => c.profile_id as string))];
      if (assistants.length > 0) {
        const { data: adhesions } = await supabase
          .from("projet_membres")
          .select("profile_id, created_at, projets(profiles!projets_owner_id_fkey(id, comedien_pool_id))")
          .in("profile_id", assistants)
          .order("created_at", { ascending: true })
          .returns<{ profile_id: string; projets: { profiles: { id: string; comedien_pool_id: string | null } | null } | null }[]>();
        const premiere = new Map<string, string>();
        for (const a of adhesions ?? []) {
          const cheffe = a.projets?.profiles;
          if (cheffe && !premiere.has(a.profile_id)) premiere.set(a.profile_id, cheffe.comedien_pool_id ?? cheffe.id);
        }
        for (const [id, equipe] of premiere) if (equipe === equipeId) ids.add(id);
      }
    }
  }
  const noms = await nomsDesProfils(supabase, [...ids]);
  return [...noms].map(([id, nom]) => ({ id, nom })).sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
}

// Toutes les demandes des fils de la personne : ce qui reste à faire, et ce qui a été coché depuis 30 jours. Avec
// les personnes à qui confier une nouvelle demande dans le fil affiché. Les consulter les marque comme vues.
export async function lireRappels(cle: string): Promise<{ error?: string; rappels: RappelEquipe[]; membres: MembreEquipe[] }> {
  const ctx = await contexte();
  if (!ctx) return { error: "Non autorisé.", rappels: [], membres: [] };
  if (!filPermis(ctx, cle)) return { error: "Fil introuvable.", rappels: [], membres: [] };
  const { supabase, profile, projets } = ctx;
  const depuis = new Date(Date.now() - ANCIENNETE_MAX_MS).toISOString();
  const [{ data, error }, membres] = await Promise.all([
    supabase.from("equipe_rappels").select(COLONNES_RAPPEL).or(filtreDesFils(ctx)).or(`fait_at.is.null,fait_at.gte.${depuis}`)
      .order("created_at", { ascending: false }).limit(400).returns<LigneRappel[]>(),
    membresDuFil(ctx, cle),
  ]);
  if (error) return { error: "Rappels impossibles à lire, réessaie.", rappels: [], membres };
  const lignes = data ?? [];
  const personnes = lignes.flatMap((r) => [r.cree_par, r.assigne_a, r.fait_par]);
  const [noms, photos] = await Promise.all([nomsDesProfils(supabase, personnes), photosDesProfils(supabase, personnes)]);
  const nomProjet = new Map(projets.map((p) => [p.id, p.nom]));
  await marquerVu(ctx, "rappels");
  return {
    membres,
    rappels: lignes.map((r) => ({
      id: r.id,
      cle: r.projet_id ?? FIL_GENERAL,
      fil: r.projet_id ? nomProjet.get(r.projet_id) ?? "Projet" : "Général",
      texte: r.texte,
      de: (r.cree_par && noms.get(r.cree_par)) || "Ancien membre de l'équipe",
      dePhoto: (r.cree_par && photos.get(r.cree_par)) || null,
      deMoi: r.cree_par === profile.id,
      pour: r.assigne_a ? noms.get(r.assigne_a) ?? null : null,
      pourPhoto: (r.assigne_a && photos.get(r.assigne_a)) || null,
      pourMoi: r.assigne_a === profile.id,
      echeance: r.echeance,
      pageLien: pageLienPropre(r.page_lien),
      pageNom: r.page_nom,
      le: r.created_at,
      fait: !!r.fait_at,
      faitLe: r.fait_at,
      faitPar: r.fait_par ? noms.get(r.fait_par) ?? null : null,
      supprimable: r.cree_par === profile.id || r.assigne_a === profile.id || r.cree_par === null,
    })),
  };
}

export async function creerRappel(
  cle: string,
  demande: { texte: string; pour: string | null; echeance: string | null; pageLien: string | null; pageNom: string | null }
): Promise<{ error?: string }> {
  const ctx = await contexte();
  if (!ctx) return { error: "Non autorisé." };
  if (!filPermis(ctx, cle)) return { error: "Fil introuvable." };
  const texte = typeof demande?.texte === "string" ? demande.texte.trim() : "";
  if (!texte) return { error: "Écris la demande." };
  if (texte.length > RAPPEL_MAX) return { error: `Demande trop longue (${RAPPEL_MAX} caractères au plus).` };
  // La personne choisie doit faire partie du fil : une demande ne se confie pas à quelqu'un qui ne la verrait pas.
  const pour = typeof demande.pour === "string" && demande.pour ? demande.pour : null;
  if (pour && !(await membresDuFil(ctx, cle)).some((m) => m.id === pour)) return { error: "Cette personne n'a pas accès à ce fil." };
  if (demande.echeance && !echeancePropre(demande.echeance)) return { error: "Date non valable." };
  const pageLien = pageLienPropre(demande.pageLien);
  const { error } = await ctx.supabase.from("equipe_rappels").insert({
    equipe_id: cle === FIL_GENERAL ? ctx.equipeId : null,
    projet_id: cle === FIL_GENERAL ? null : cle,
    texte,
    cree_par: ctx.profile.id,
    assigne_a: pour,
    echeance: echeancePropre(demande.echeance),
    page_lien: pageLien,
    page_nom: pageLien && typeof demande.pageNom === "string" ? demande.pageNom.replace(/\s+/g, " ").trim().slice(0, 120) || null : null,
  });
  return error ? { error: "Demande non enregistrée, réessaie." } : {};
}

async function rappelAccessible(ctx: Contexte, id: string): Promise<LigneRappel | null> {
  if (!UUID.test(id)) return null;
  const { data } = await ctx.supabase.from("equipe_rappels").select(COLONNES_RAPPEL).eq("id", id).maybeSingle<LigneRappel>();
  return data && rappelPermis(ctx, data) ? data : null;
}

// Cocher (ou rouvrir) une demande : toute personne du fil peut le faire, et son nom est gardé.
export async function cocherRappel(id: string, fait: boolean): Promise<{ error?: string }> {
  const ctx = await contexte();
  if (!ctx) return { error: "Non autorisé." };
  const rappel = await rappelAccessible(ctx, id);
  if (!rappel) return { error: "Demande introuvable." };
  const { error } = await ctx.supabase.from("equipe_rappels")
    .update(fait ? { fait_at: new Date().toISOString(), fait_par: ctx.profile.id } : { fait_at: null, fait_par: null })
    .eq("id", id);
  return error ? { error: "Changement non enregistré, réessaie." } : {};
}

// Supprimer : réservé à la personne qui a écrit la demande et à celle à qui elle est confiée.
export async function supprimerRappel(id: string): Promise<{ error?: string }> {
  const ctx = await contexte();
  if (!ctx) return { error: "Non autorisé." };
  const rappel = await rappelAccessible(ctx, id);
  if (!rappel) return { error: "Demande introuvable." };
  if (rappel.cree_par !== null && rappel.cree_par !== ctx.profile.id && rappel.assigne_a !== ctx.profile.id) {
    return { error: "Seule la personne qui a écrit cette demande, ou celle à qui elle est confiée, peut la supprimer." };
  }
  const { error } = await ctx.supabase.from("equipe_rappels").delete().eq("id", id);
  return error ? { error: "Suppression non enregistrée, réessaie." } : {};
}
