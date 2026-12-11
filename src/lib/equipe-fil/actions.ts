"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getCurrentProfile, getAccessibleProjetIds, idsOrNone, type CurrentProfile } from "@/lib/auth/session";
import { equipesModeles } from "@/lib/templates/equipe";
import { getCurrentProjetId } from "@/lib/projet-context";
import { nomComplet } from "@/lib/noms";
import {
  FIL_GENERAL,
  TEXTE_MAX,
  grouperEnvois,
  lienNotification,
  sectionEnvoi,
  sectionNotification,
  texteEnvoi,
  type EtatEquipe,
  type LigneActivite,
  type MailEquipe,
  type MessageEquipe,
} from "./activite";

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
  await ctx.supabase.from("equipe_vues").upsert({ profile_id: ctx.profile.id, cle, vu_at: new Date().toISOString() });
}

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

// État léger, demandé à intervalles réguliers : fils, nombre de messages non lus, dernier message reçu, et s'il y a du
// nouveau dans l'activité du fil affiché.
export async function etatEquipe(cleActivite: string | null): Promise<EtatEquipe | null> {
  const ctx = await contexte();
  if (!ctx) return null;
  const { supabase, profile, projets, equipeId } = ctx;
  const depuis = new Date(Date.now() - ANCIENNETE_MAX_MS).toISOString();
  const projetIds = projets.map((p) => p.id);
  const filtreFils = projetIds.length > 0 ? `equipe_id.eq.${equipeId},projet_id.in.(${projetIds.join(",")})` : `equipe_id.eq.${equipeId}`;
  const [vu, { data: recents }, projetCourant] = await Promise.all([
    vues(ctx),
    supabase
      .from("equipe_messages")
      .select("id, equipe_id, projet_id, auteur_id, texte, created_at")
      .or(filtreFils)
      .gte("created_at", depuis)
      .order("created_at", { ascending: false })
      .limit(300)
      .returns<{ id: string; equipe_id: string | null; projet_id: string | null; auteur_id: string | null; texte: string; created_at: string }[]>(),
    getCurrentProjetId(),
  ]);
  const nonLus = new Map<string, number>();
  let dernier: { cle: string; id: string; auteurId: string | null; texte: string } | null = null;
  for (const m of recents ?? []) {
    if (m.auteur_id === profile.id) continue;
    const cle = m.projet_id ?? FIL_GENERAL;
    const vuLe = vu.get(`chat:${cle}`);
    if (vuLe && m.created_at <= vuLe) continue;
    nonLus.set(cle, (nonLus.get(cle) ?? 0) + 1);
    if (!dernier) dernier = { cle, id: m.id, auteurId: m.auteur_id, texte: m.texte };
  }
  const noms = dernier ? await nomsDesProfils(supabase, [dernier.auteurId]) : new Map<string, string>();

  // Activité : y a-t-il quelque chose de plus récent que la dernière consultation, fait par quelqu'un d'autre ?
  const cle = cleActivite && filPermis(ctx, cleActivite) ? cleActivite : FIL_GENERAL;
  const idsActivite = cle === FIL_GENERAL ? projetIds : [cle];
  let activiteNouvelle = false;
  if (idsActivite.length > 0) {
    const vuLe = vu.get(`activite:${cle}`) ?? depuis;
    const [{ data: n }, { data: m }] = await Promise.all([
      supabase.from("notifications").select("id").in("projet_id", idsActivite).gt("created_at", vuLe).limit(1),
      supabase.from("figurant_messages").select("id").eq("sender", "staff").in("projet_id", idsActivite)
        .gt("created_at", vuLe).or(`envoye_par.is.null,envoye_par.neq.${profile.id}`).limit(1),
    ]);
    activiteNouvelle = (n?.length ?? 0) > 0 || (m?.length ?? 0) > 0;
  }

  return {
    moi: profile.id,
    fils: [
      { cle: FIL_GENERAL, nom: "Général", nonLus: nonLus.get(FIL_GENERAL) ?? 0 },
      ...projets.map((p) => ({ cle: p.id, nom: p.nom, nonLus: nonLus.get(p.id) ?? 0 })),
    ],
    projetCourant: projetCourant && projetIds.includes(projetCourant) ? projetCourant : null,
    dernier: dernier ? { cle: dernier.cle, id: dernier.id, auteur: (dernier.auteurId && noms.get(dernier.auteurId)) || "Quelqu'un de l'équipe", texte: dernier.texte.slice(0, 140) } : null,
    activiteNouvelle,
  };
}

// Les 80 derniers messages d'un fil, du plus ancien au plus récent. Les lire les marque comme vus.
export async function lireFil(cle: string): Promise<{ error?: string; messages: MessageEquipe[] }> {
  const ctx = await contexte();
  if (!ctx) return { error: "Non autorisé.", messages: [] };
  if (!filPermis(ctx, cle)) return { error: "Fil introuvable.", messages: [] };
  let q = ctx.supabase.from("equipe_messages").select("id, auteur_id, texte, created_at").order("created_at", { ascending: false }).limit(80);
  q = cle === FIL_GENERAL ? q.eq("equipe_id", ctx.equipeId) : q.eq("projet_id", cle);
  const { data, error } = await q.returns<{ id: string; auteur_id: string | null; texte: string; created_at: string }[]>();
  if (error) return { error: "Messages impossibles à lire, réessaie.", messages: [] };
  const noms = await nomsDesProfils(ctx.supabase, (data ?? []).map((m) => m.auteur_id));
  await marquerVu(ctx, `chat:${cle}`);
  return {
    messages: (data ?? []).reverse().map((m) => ({
      id: m.id,
      auteurId: m.auteur_id,
      auteur: (m.auteur_id && noms.get(m.auteur_id)) || "Ancien membre de l'équipe",
      texte: m.texte,
      le: m.created_at,
      deMoi: m.auteur_id === ctx.profile.id,
    })),
  };
}

export async function envoyerMessageEquipe(cle: string, texte: string): Promise<{ error?: string }> {
  const ctx = await contexte();
  if (!ctx) return { error: "Non autorisé." };
  if (!filPermis(ctx, cle)) return { error: "Fil introuvable." };
  const propre = typeof texte === "string" ? texte.trim() : "";
  if (!propre) return { error: "Message vide." };
  if (propre.length > TEXTE_MAX) return { error: `Message trop long (${TEXTE_MAX} caractères au plus).` };
  const { error } = await ctx.supabase.from("equipe_messages").insert({
    equipe_id: cle === FIL_GENERAL ? ctx.equipeId : null,
    projet_id: cle === FIL_GENERAL ? null : cle,
    auteur_id: ctx.profile.id,
    texte: propre,
  });
  if (error) return { error: "Message non enregistré, réessaie." };
  await marquerVu(ctx, `chat:${cle}`);
  return {};
}

// Tableau d'activité d'un projet (ou de tous ses projets, pour le fil « Général ») : ce que l'équipe a envoyé — lu dans
// l'historique des messages aux profils, sans double saisie — et ce qui est arrivé de l'extérieur (self-tapes,
// candidatures, réponses, avis sur les liens partagés), lu dans les notifications. Le consulter le marque comme vu.
export async function lireActivite(cle: string): Promise<{ error?: string; lignes: LigneActivite[] }> {
  const ctx = await contexte();
  if (!ctx) return { error: "Non autorisé.", lignes: [] };
  if (!filPermis(ctx, cle)) return { error: "Projet introuvable.", lignes: [] };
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
  ].sort((a, b) => b.le.localeCompare(a.le)).slice(0, 100);
  await marquerVu(ctx, `activite:${cle}`);
  return { lignes };
}
