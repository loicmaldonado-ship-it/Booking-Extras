"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkAnnonceAccess } from "./access";

export type QuestionTemplate = { id: string; label: string; avec_precision: boolean; ouverte: boolean };
// avec_precision : un « Oui » demande une précision écrite (« Parles-tu une autre langue ? Oui → wolof »).
// ouverte : la personne écrit sa réponse (« De la part de qui viens-tu ? »), pas de Oui / Non.
export type AnnonceQuestion = { id: string; annonce_id: string; label: string; ordre: number; avec_precision: boolean; ouverte: boolean };

// Équipe de la cheffe propriétaire du projet de l'annonce (même clé que les
// modèles de messages et les fiches comédien·nes) : les questions
// enregistrées ne sont proposées qu'à cette équipe.
async function equipeDeLAnnonce(annonceId: string): Promise<string | null> {
  const { data } = await createAdminClient()
    .from("annonces")
    .select("projets(profiles!projets_owner_id_fkey(id, comedien_pool_id))")
    .eq("id", annonceId)
    .maybeSingle<{ projets: { profiles: { id: string; comedien_pool_id: string | null } | null } | null }>();
  const owner = data?.projets?.profiles;
  return owner ? (owner.comedien_pool_id ?? owner.id) : null;
}

export async function getQuestionTemplates(annonceId: string): Promise<QuestionTemplate[]> {
  const accessError = await checkAnnonceAccess(annonceId);
  if (accessError) return [];
  const equipeId = await equipeDeLAnnonce(annonceId);
  if (!equipeId) return [];
  const supabase = createAdminClient();
  // Celles de l'équipe, puis les questions prêtes à l'emploi (communes).
  const { data } = await supabase
    .from("question_templates")
    .select("id, label, equipe_id, avec_precision, ouverte")
    .or(`equipe_id.eq.${equipeId},equipe_id.is.null`)
    .order("label");
  const vues = new Set<string>();
  return [...(data ?? []).filter((q) => q.equipe_id), ...(data ?? []).filter((q) => !q.equipe_id)]
    .filter((q) => !vues.has(q.label) && !!vues.add(q.label))
    .map((q) => ({ id: q.id, label: q.label, avec_precision: !!q.avec_precision, ouverte: !!q.ouverte }));
}


export async function addAnnonceQuestion(annonceId: string, _prevState: unknown, formData: FormData) {
  const accessError = await checkAnnonceAccess(annonceId);
  if (accessError) return { error: accessError };

  const label = String(formData.get("label") ?? "").trim();
  if (!label) return { error: "Question requise." };
  // Question ouverte : réponse écrite, donc jamais de « si oui, précise ».
  const ouverte = formData.get("type_reponse") === "ouverte";
  const avecPrecision = !ouverte && formData.get("avec_precision") === "on";

  const supabase = createAdminClient();

  const { count } = await supabase
    .from("annonce_questions")
    .select("id", { count: "exact", head: true })
    .eq("annonce_id", annonceId);

  const { error } = await supabase.from("annonce_questions").insert({
    annonce_id: annonceId,
    label,
    ordre: count ?? 0,
    avec_precision: avecPrecision,
    ouverte,
  });
  if (error) return { error: error.message };

  const equipeId = await equipeDeLAnnonce(annonceId);
  if (equipeId) {
    // Mémorisation facultative de la question comme modèle d'équipe : la question est déjà ajoutée à l'annonce,
    // un échec ici ne doit pas l'annuler ni être présenté comme une erreur (BUG-13 : cas volontairement toléré).
    await supabase
      .from("question_templates")
      .upsert({ label, equipe_id: equipeId, avec_precision: avecPrecision, ouverte }, { onConflict: "equipe_id,label" });
  }

  revalidatePath(`/annonces/${annonceId}`);
  return { success: true as const };
}

export async function removeAnnonceQuestion(id: string, annonceId: string) {
  const accessError = await checkAnnonceAccess(annonceId);
  if (accessError) throw new Error(accessError);

  const supabase = createAdminClient();
  const { error } = await supabase.from("annonce_questions").delete().eq("id", id).eq("annonce_id", annonceId);
  if (error) throw new Error(error.message);
  revalidatePath(`/annonces/${annonceId}`);
}

// Demander (ou plus) une précision quand on répond oui, sur une question déjà posée. Les réponses déjà reçues ne
// changent pas ; seules les prochaines candidatures auront la case « Précise ».
export async function setQuestionPrecision(id: string, annonceId: string, avecPrecision: boolean) {
  const accessError = await checkAnnonceAccess(annonceId);
  if (accessError) return { error: accessError };
  const { data, error } = await createAdminClient()
    .from("annonce_questions")
    .update({ avec_precision: avecPrecision === true })
    .eq("id", id)
    .eq("annonce_id", annonceId)
    .select("id")
    .maybeSingle();
  if (error || !data) return { error: "La question n'a pas pu être modifiée. Recharge la page et réessaie." };
  revalidatePath(`/annonces/${annonceId}`);
  return { success: true as const };
}
