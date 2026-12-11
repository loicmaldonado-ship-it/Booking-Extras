"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { checkProjetAccess, getCurrentProfile } from "@/lib/auth/session";
import { createNotification } from "@/lib/notifications/create";
import { nomComplet } from "@/lib/noms";
import { formatDateShort } from "@/lib/format-date";
import { COLONNES_OPTIONS_DOC } from "@/lib/partage/data";

// Suivi des liens de partage (lien réal du casting, documents, essayages,
// lien d'une journée) : qui les a ouverts, qui est en ligne, et un fil de
// commentaires avec l'équipe. Les liens de validation MES ont leurs propres
// actions (lib/validation/actions.ts) sur les mêmes tables.

export type TypeLienSuivi = "casting" | "documents" | "essayages" | "journee" | "tenues" | "costume";

const VISITEUR_RE = /^[A-Za-z0-9-]{8,64}$/;
const EN_LIGNE_MS = 70_000;

const LIBELLES: Record<TypeLienSuivi, string> = {
  casting: "le lien réal du casting",
  documents: "le lien documents",
  essayages: "le lien essayages",
  tenues: "le lien des propositions de tenues",
  costume: "le lien costume",
  journee: "le lien de la journée",
};

type LienResolu = { type: TypeLienSuivi; id: string; projetId: string; libelle: string; retour: string };

async function lienParToken(token: string): Promise<LienResolu | null> {
  if (!/^[A-Za-z0-9-]{16,64}$/.test(token)) return null;
  const supabase = createAdminClient();
  const { data: lien } = await supabase.from("partage_liens").select("id, projet_id, type").eq("token", token).maybeSingle();
  if (lien && ["casting", "documents", "essayages", "tenues", "costume"].includes(lien.type)) {
    const type = lien.type as TypeLienSuivi;
    return {
      type,
      id: lien.id,
      projetId: lien.projet_id,
      libelle: LIBELLES[type],
      retour: type === "casting" ? "/casting" : type === "essayages" ? "/essayages" : type === "tenues" ? "/bookings" : "/partage",
    };
  }
  const { data: journee } = await supabase.from("partage_journee_liens").select("id, projet_id, date").eq("token", token).maybeSingle();
  if (journee) {
    return {
      type: "journee",
      id: journee.id,
      projetId: journee.projet_id,
      libelle: `le lien de la journée du ${formatDateShort(journee.date)}`,
      retour: `/bookings/documents?projet_id=${journee.projet_id}&date=${journee.date}`,
    };
  }
  return null;
}

// Côté équipe : retrouve le lien d'un projet (et d'une date pour une journée).
async function lienDuProjet(projetId: string, type: TypeLienSuivi, date?: string, categorie: string | null = null) {
  const supabase = createAdminClient();
  if (type === "journee") {
    if (!date) return null;
    const { data } = await supabase.from("partage_journee_liens").select("id").eq("projet_id", projetId).eq("date", date).maybeSingle();
    return data?.id ?? null;
  }
  const base = supabase.from("partage_liens").select("id").eq("projet_id", projetId).eq("type", type);
  const { data } = await (categorie ? base.eq("categorie", categorie) : base.is("categorie", null)).maybeSingle();
  return data?.id ?? null;
}

export type CommentairePartage = {
  id: string;
  auteur: string;
  equipe: boolean;
  texte: string;
  created_at: string;
  // Profil visé (commentaire posé sur un profil du lien réal du casting).
  profil: string | null;
};

async function lireCommentaires(type: TypeLienSuivi, lienId: string): Promise<CommentairePartage[]> {
  const { data } = await createAdminClient()
    .from("partage_commentaires")
    .select("id, auteur, visiteur_id, texte, created_at, casting_entries(figurants(prenom, nom)), figurants(prenom, nom)")
    .eq("lien_type", type)
    .eq("lien_id", lienId)
    .order("created_at")
    .limit(300)
    .returns<
      {
        id: string;
        auteur: string;
        visiteur_id: string | null;
        texte: string;
        created_at: string;
        casting_entries: { figurants: { prenom: string; nom: string } | null } | null;
        figurants: { prenom: string; nom: string } | null;
      }[]
    >();
  return (data ?? []).map((c) => ({
    id: c.id,
    auteur: c.auteur,
    equipe: !c.visiteur_id,
    texte: c.texte,
    created_at: c.created_at,
    // Profil du lien réal (casting_entries) ou profil d'un lien Documents / Essayages (figurants).
    profil: c.casting_entries?.figurants ? nomComplet(c.casting_entries.figurants) : c.figurants ? nomComplet(c.figurants) : null,
  }));
}

// ---------- Page publique ----------

export async function signalerVisitePartage(token: string, visiteurId: string, prenom: string, role: string): Promise<{ error?: string }> {
  const lien = await lienParToken(token);
  const p = prenom.trim().slice(0, 60);
  if (!lien || !VISITEUR_RE.test(visiteurId) || !p) return { error: "Lien invalide." };
  const { error } = await createAdminClient()
    .from("partage_visites")
    .upsert(
      { lien_type: lien.type, lien_id: lien.id, visiteur_id: visiteurId, prenom: p, role: role.trim().slice(0, 60), derniere_vue: new Date().toISOString() },
      { onConflict: "lien_type,lien_id,visiteur_id" }
    );
  return error ? { error: error.message } : {};
}

export async function commentairesDuLien(token: string): Promise<CommentairePartage[]> {
  const lien = await lienParToken(token);
  return lien ? lireCommentaires(lien.type, lien.id) : [];
}

export async function commenterPartage(token: string, visiteurId: string, texte: string): Promise<{ error?: string }> {
  const lien = await lienParToken(token);
  const t = texte.trim().slice(0, 2000);
  if (!lien || !VISITEUR_RE.test(visiteurId)) return { error: "Lien invalide." };
  if (!t) return { error: "Message vide." };
  const supabase = createAdminClient();
  const { data: v } = await supabase
    .from("partage_visites")
    .select("prenom, role")
    .eq("lien_type", lien.type)
    .eq("lien_id", lien.id)
    .eq("visiteur_id", visiteurId)
    .maybeSingle();
  if (!v) return { error: "Indique d'abord ton prénom." };
  const qui = v.role ? `${v.prenom} (${v.role})` : v.prenom;
  const { error } = await supabase
    .from("partage_commentaires")
    .insert({ lien_type: lien.type, lien_id: lien.id, visiteur_id: visiteurId, auteur: qui, texte: t });
  if (error) return { error: error.message };
  await createNotification("partage", `💬 ${qui} sur ${lien.libelle} : ${t.slice(0, 80)}`, {
    projetId: lien.projetId,
    lien: lien.retour,
  });
  return {};
}

// ---------- Commentaires par profil (liens Documents et Essayages) ----------

export type CommentaireProfilDoc = { id: string; auteur: string; texte: string; created_at: string };

// Le lien, seulement s'il est de type Documents ou Essayages et que l'équipe y a laissé les commentaires par profil.
async function lienDocCommentable(token: string): Promise<LienResolu | null> {
  const lien = await lienParToken(token);
  if (!lien || (lien.type !== "documents" && lien.type !== "essayages" && lien.type !== "costume")) return null;
  const { data } = await createAdminClient()
    .from("partage_liens")
    .select(COLONNES_OPTIONS_DOC.commentairesProfil)
    .eq("id", lien.id)
    .maybeSingle<Record<string, boolean>>();
  return data?.[COLONNES_OPTIONS_DOC.commentairesProfil] ? lien : null;
}

// La personne figure bien sur ce lien : bookée (non annulée) sur le projet pour un lien Documents, en essayage
// confirmé ou fait pour un lien Essayages. On ne commente jamais quelqu'un que le lien ne montre pas.
async function profilSurLeLien(lien: LienResolu, figurantId: string): Promise<string | null> {
  if (!/^[0-9a-f-]{36}$/i.test(figurantId)) return null;
  const supabase = createAdminClient();
  const enEssayage = () => supabase.from("essayages").select("id").eq("projet_id", lien.projetId).eq("figurant_id", figurantId).in("statut", ["confirmé", "fait"]).limit(1);
  const booke = () => supabase.from("bookings").select("id").eq("projet_id", lien.projetId).eq("figurant_id", figurantId).neq("statut", "annulé").limit(1);
  // Le lien costume montre les deux : fiches des journées et fiches des essayages.
  const lectures = lien.type === "essayages" ? [enEssayage()] : lien.type === "costume" ? [booke(), enEssayage()] : [booke()];
  const [presences, { data: f }] = await Promise.all([
    Promise.all(lectures),
    supabase.from("figurants").select("prenom, nom").eq("id", figurantId).maybeSingle(),
  ]);
  return presences.some((r) => (r.data ?? []).length > 0) && f ? nomComplet(f) : null;
}

// Tous les commentaires par profil d'un lien, en une lecture (une page de fiches peut montrer des centaines de profils).
export async function commentairesProfilsDuLien(token: string): Promise<Record<string, CommentaireProfilDoc[]>> {
  const lien = await lienDocCommentable(token);
  if (!lien) return {};
  const { data } = await createAdminClient()
    .from("partage_commentaires")
    .select("id, figurant_id, auteur, texte, created_at")
    .eq("lien_type", lien.type)
    .eq("lien_id", lien.id)
    .not("figurant_id", "is", null)
    .order("created_at")
    .limit(1000);
  const parProfil: Record<string, CommentaireProfilDoc[]> = {};
  for (const c of data ?? []) {
    (parProfil[c.figurant_id as string] ??= []).push({ id: c.id, auteur: c.auteur, texte: c.texte, created_at: c.created_at });
  }
  return parProfil;
}

export async function commenterProfilPartage(
  token: string,
  visiteurId: string,
  figurantId: string,
  texte: string
): Promise<{ error?: string; commentaire?: CommentaireProfilDoc }> {
  const lien = await lienDocCommentable(token);
  const t = texte.trim().slice(0, 2000);
  if (!lien || !VISITEUR_RE.test(visiteurId)) return { error: "Lien invalide." };
  if (!t) return { error: "Message vide." };
  const supabase = createAdminClient();
  const [nom, { data: v }] = await Promise.all([
    profilSurLeLien(lien, figurantId),
    supabase.from("partage_visites").select("prenom, role").eq("lien_type", lien.type).eq("lien_id", lien.id).eq("visiteur_id", visiteurId).maybeSingle(),
  ]);
  if (!nom) return { error: "Ce profil n'est plus sur le lien." };
  if (!v) return { error: "Indique d'abord ton prénom." };
  const qui = v.role ? `${v.prenom} (${v.role})` : v.prenom;
  const { data: cree, error } = await supabase
    .from("partage_commentaires")
    .insert({ lien_type: lien.type, lien_id: lien.id, visiteur_id: visiteurId, auteur: qui, figurant_id: figurantId, texte: t })
    .select("id, auteur, texte, created_at")
    .single();
  if (error || !cree) return { error: error?.message ?? "Le commentaire n'a pas été enregistré." };
  await createNotification("partage", `💬 ${qui} sur ${nom} (${lien.libelle}) : ${t.slice(0, 80)}`, { projetId: lien.projetId, lien: lien.retour });
  return { commentaire: cree };
}

// ---------- Côté équipe ----------

export type SuiviPartage = {
  visites: { visiteur_id: string; prenom: string; role: string; derniere_vue: string; enLigne: boolean }[];
  commentaires: CommentairePartage[];
};

export async function lireSuiviPartage(projetId: string, type: TypeLienSuivi, date?: string, categorie: string | null = null): Promise<SuiviPartage | { error: string }> {
  const accessError = await checkProjetAccess(projetId);
  if (accessError) return { error: accessError };
  const lienId = await lienDuProjet(projetId, type, date, categorie);
  if (!lienId) return { visites: [], commentaires: [] };
  const [{ data: visites }, commentaires] = await Promise.all([
    createAdminClient()
      .from("partage_visites")
      .select("visiteur_id, prenom, role, derniere_vue")
      .eq("lien_type", type)
      .eq("lien_id", lienId)
      .order("derniere_vue", { ascending: false }),
    lireCommentaires(type, lienId),
  ]);
  const maintenant = Date.now();
  return {
    visites: (visites ?? []).map((v) => ({ ...v, enLigne: maintenant - new Date(v.derniere_vue).getTime() < EN_LIGNE_MS })),
    commentaires,
  };
}

export async function repondrePartage(projetId: string, type: TypeLienSuivi, texte: string, date?: string, categorie: string | null = null): Promise<{ error?: string }> {
  const accessError = await checkProjetAccess(projetId);
  if (accessError) return { error: accessError };
  const t = texte.trim().slice(0, 2000);
  if (!t) return { error: "Message vide." };
  const lienId = await lienDuProjet(projetId, type, date, categorie);
  if (!lienId) return { error: "Lien introuvable." };
  const profile = await getCurrentProfile();
  const { error } = await createAdminClient()
    .from("partage_commentaires")
    .insert({ lien_type: type, lien_id: lienId, profile_id: profile?.id ?? null, auteur: nomComplet(profile) || "Équipe casting", texte: t });
  return error ? { error: error.message } : {};
}
