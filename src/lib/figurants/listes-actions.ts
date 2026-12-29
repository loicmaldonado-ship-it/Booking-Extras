"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentProfile } from "@/lib/auth/session";
import { checkVisibleFigurants } from "@/lib/figurants/access";
import { equipesListes } from "./listes";
import { AJOUT_MAX, LISTES_MAX, memeNomListe, nomListe } from "./listes-regles";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const idsPropres = (ids: unknown): string[] | null =>
  Array.isArray(ids) && ids.length > 0 && ids.length <= AJOUT_MAX && ids.every((id) => typeof id === "string" && UUID.test(id))
    ? Array.from(new Set(ids as string[]))
    : null;

// Le compte, ses équipes, et — si une liste est désignée — la preuve qu'elle est bien à l'une de ses équipes.
async function contexte(listeId?: string) {
  const profile = await getCurrentProfile();
  const equipes = await equipesListes(profile);
  if (!profile || !equipes) return { error: "Non autorisé." } as const;
  const supabase = createAdminClient();
  if (listeId === undefined) return { profile, equipes, supabase, liste: null } as const;
  if (typeof listeId !== "string" || !UUID.test(listeId)) return { error: "Liste introuvable." } as const;
  const { data: liste } = await supabase.from("listes_profils").select("id, nom, equipe_id").eq("id", listeId).maybeSingle<{ id: string; nom: string; equipe_id: string }>();
  if (!liste || !equipes.lecture.includes(liste.equipe_id)) return { error: "Liste introuvable." } as const;
  return { profile, equipes, supabase, liste } as const;
}

function rafraichir(figurantIds: string[]) {
  revalidatePath("/figurants");
  if (figurantIds.length === 1) revalidatePath(`/figurants/${figurantIds[0]}`);
}

// Range des profils dans une liste existante (listeId) ou dans une nouvelle (nom). Déjà dedans : laissés tels quels.
export async function ajouterAUneListe(
  cible: { listeId?: string; nom?: string },
  figurantIds: string[]
): Promise<{ error?: string; listeId?: string; nom?: string; ajoutes?: number; dejaLa?: number }> {
  const ids = idsPropres(figurantIds);
  if (!ids) return { error: `Sélection de profils invalide (${AJOUT_MAX} au maximum).` };
  const ctx = await contexte(cible?.listeId);
  if ("error" in ctx) return { error: ctx.error };
  const visibles = await checkVisibleFigurants(ids);
  if (visibles) return { error: visibles };
  const { supabase, profile, equipes } = ctx;

  let liste = ctx.liste;
  if (!liste) {
    const nom = nomListe(typeof cible?.nom === "string" ? cible.nom : "");
    if (!nom) return { error: "Donne un nom à la liste." };
    const { data: existantes, error: lecture } = await supabase.from("listes_profils").select("id, nom, equipe_id").in("equipe_id", equipes.lecture);
    if (lecture) return { error: "La liste n'a pas pu être créée." };
    // Un nom déjà pris dans l'équipe : on range dans cette liste-là au lieu d'en créer une jumelle.
    liste = (existantes ?? []).find((l) => memeNomListe(l.nom, nom)) ?? null;
    if (!liste) {
      if ((existantes ?? []).length >= LISTES_MAX) return { error: `${LISTES_MAX} listes au maximum : supprimes-en une d'abord.` };
      const { data: creee, error } = await supabase
        .from("listes_profils")
        .insert({ equipe_id: equipes.ecriture, nom, cree_par: profile.id })
        .select("id, nom, equipe_id")
        .single<{ id: string; nom: string; equipe_id: string }>();
      if (error || !creee) return { error: "La liste n'a pas pu être créée." };
      liste = creee;
    }
  }

  const { data: deja, error: lectureMembres } = await supabase.from("liste_profils_membres").select("figurant_id").eq("liste_id", liste.id).in("figurant_id", ids);
  if (lectureMembres) return { error: "La liste n'a pas pu être lue." };
  const dejaLa = new Set((deja ?? []).map((m) => m.figurant_id));
  const nouveaux = ids.filter((id) => !dejaLa.has(id));
  if (nouveaux.length > 0) {
    const { error } = await supabase.from("liste_profils_membres").insert(nouveaux.map((figurant_id) => ({ liste_id: liste.id, figurant_id, ajoute_par: profile.id })));
    if (error) return { error: "Les profils n'ont pas pu être rangés dans la liste." };
  }
  rafraichir(ids);
  return { listeId: liste.id, nom: liste.nom, ajoutes: nouveaux.length, dejaLa: dejaLa.size };
}

// Sort des profils d'une liste : seule l'appartenance à la liste est retirée, aucune fiche n'est touchée.
export async function retirerDeLaListe(listeId: string, figurantIds: string[]): Promise<{ error?: string; retires?: number }> {
  const ids = idsPropres(figurantIds);
  if (!ids) return { error: `Sélection de profils invalide (${AJOUT_MAX} au maximum).` };
  const ctx = await contexte(listeId);
  if ("error" in ctx) return { error: ctx.error };
  const { data, error } = await ctx.supabase.from("liste_profils_membres").delete().eq("liste_id", ctx.liste!.id).in("figurant_id", ids).select("figurant_id");
  if (error) return { error: "Les profils n'ont pas pu être retirés de la liste." };
  rafraichir(ids);
  return { retires: (data ?? []).length };
}

export async function renommerListe(listeId: string, nom: string): Promise<{ error?: string; nom?: string }> {
  const ctx = await contexte(listeId);
  if ("error" in ctx) return { error: ctx.error };
  const propre = nomListe(typeof nom === "string" ? nom : "");
  if (!propre) return { error: "Donne un nom à la liste." };
  if (propre === ctx.liste!.nom) return { nom: propre };
  const { data: autres } = await ctx.supabase.from("listes_profils").select("id, nom").in("equipe_id", ctx.equipes.lecture).neq("id", ctx.liste!.id);
  if ((autres ?? []).some((l) => memeNomListe(l.nom, propre))) return { error: `Une liste « ${propre} » existe déjà.` };
  const { error } = await ctx.supabase.from("listes_profils").update({ nom: propre }).eq("id", ctx.liste!.id);
  if (error) return { error: "La liste n'a pas pu être renommée." };
  revalidatePath("/figurants");
  return { nom: propre };
}

// Supprime la liste et ses rangements ; les fiches des profils ne sont pas touchées.
export async function supprimerListe(listeId: string): Promise<{ error?: string }> {
  const ctx = await contexte(listeId);
  if ("error" in ctx) return { error: ctx.error };
  const { error } = await ctx.supabase.from("listes_profils").delete().eq("id", ctx.liste!.id);
  if (error) return { error: "La liste n'a pas pu être supprimée." };
  revalidatePath("/figurants");
  return {};
}
