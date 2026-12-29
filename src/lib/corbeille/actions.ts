"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkProjetAccess, getCurrentProfile } from "@/lib/auth/session";
import { nomComplet } from "@/lib/noms";
import { effacerFichiersCorbeille } from "./corbeille";
import { causeEchec, limiteCorbeille, messageEchec, messageRestauration, type ElementCorbeille, type GenreCorbeille, type ResultatRestauration } from "./regles";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Ligne = {
  id: string;
  genre: GenreCorbeille;
  projet_id: string | null;
  titre: string;
  detail: string | null;
  supprime_le: string;
  auteur: { prenom: string | null; nom: string | null } | null;
};

// Une copie liée à un projet : il faut l'accès au projet. Une fiche de la Base Profils (sans projet) : compte
// propriétaire seulement — comme la suppression d'une fiche.
async function droitSur(projetId: string | null): Promise<string | null> {
  const profile = await getCurrentProfile();
  if (!profile) return "Non autorisé.";
  if (projetId) return checkProjetAccess(projetId);
  return profile.isOwner ? null : "Non autorisé.";
}

// Ce que contient la corbeille pour un projet (rôles, journées, personnes retirées) ou pour la Base Profils (fiches).
export async function lireCorbeille(cible: { projetId?: string | null; fiches?: boolean }): Promise<{ elements?: ElementCorbeille[]; error?: string }> {
  const projetId = cible?.fiches ? null : (cible?.projetId ?? "");
  if (projetId !== null && !UUID.test(projetId)) return { error: "Projet introuvable." };
  const refus = await droitSur(projetId);
  if (refus) return { error: refus };
  let requete = createAdminClient()
    .from("corbeille")
    .select("id, genre, projet_id, titre, detail, supprime_le, auteur:profiles!corbeille_supprime_par_fkey(prenom, nom)")
    .gt("supprime_le", limiteCorbeille(new Date()))
    .order("supprime_le", { ascending: false })
    .limit(200);
  requete = projetId ? requete.eq("projet_id", projetId) : requete.is("projet_id", null).eq("genre", "fiche");
  const { data, error } = await requete.returns<Ligne[]>();
  if (error) return { error: "La corbeille n'a pas pu être lue." };
  return {
    elements: (data ?? []).map((l) => ({
      id: l.id,
      genre: l.genre,
      titre: l.titre,
      detail: l.detail,
      supprimeLe: l.supprime_le,
      supprimePar: l.auteur && (l.auteur.prenom || l.auteur.nom) ? nomComplet({ prenom: l.auteur.prenom ?? "", nom: l.auteur.nom ?? "" }) : null,
    })),
  };
}

async function element(id: string) {
  if (typeof id !== "string" || !UUID.test(id)) return { error: "Élément introuvable." } as const;
  const supabase = createAdminClient();
  const { data } = await supabase
    .from("corbeille")
    .select("id, genre, projet_id, fichiers, supprime_le")
    .eq("id", id)
    .maybeSingle<{ id: string; genre: GenreCorbeille; projet_id: string | null; fichiers: unknown; supprime_le: string }>();
  if (!data || data.supprime_le <= limiteCorbeille(new Date())) return { error: "Cet élément n'est plus dans la corbeille." } as const;
  const refus = await droitSur(data.projet_id);
  if (refus) return { error: refus } as const;
  return { supabase, ligne: data } as const;
}

function relire(genre: GenreCorbeille) {
  if (genre === "role") revalidatePath("/casting");
  else if (genre === "fiche") revalidatePath("/figurants");
  else {
    revalidatePath("/bookings");
    revalidatePath("/bookings/documents");
    revalidatePath("/bookings/planning");
  }
}

// Remet en place une copie : tout revient d'un coup, ou rien (la copie reste alors dans la corbeille).
export async function restaurerDeLaCorbeille(id: string): Promise<{ error?: string; message?: string }> {
  const ctx = await element(id);
  if ("error" in ctx) return { error: ctx.error };
  const { supabase, ligne } = ctx;

  // Personnes retirées : leur journée doit exister (elle a pu être supprimée après leur retrait).
  if (ligne.genre === "bookings" && ligne.projet_id) {
    const { data: copie } = await supabase.from("corbeille").select("contenu").eq("id", id).maybeSingle<{ contenu: { groupes?: { l?: { date?: string }[] }[] } }>();
    const dates = Array.from(new Set((copie?.contenu?.groupes?.[0]?.l ?? []).map((b) => b.date).filter((d): d is string => typeof d === "string")));
    if (dates.length > 0) {
      await supabase.from("journees").upsert(dates.map((date) => ({ projet_id: ligne.projet_id, date })), { onConflict: "projet_id,date", ignoreDuplicates: true });
    }
  }

  const { data, error } = await supabase.rpc("corbeille_restaurer", { p_id: id });
  if (error) return { error: messageEchec(ligne.genre, causeEchec(error.message) ?? "inconnu") };
  const resultat = data as (ResultatRestauration & { erreur?: string }) | null;
  if (!resultat || resultat.erreur) return { error: "Cet élément n'est plus dans la corbeille." };
  relire(ligne.genre);
  return { message: messageRestauration(ligne.genre, resultat) };
}

// Efface la copie et ses fichiers tout de suite, sans attendre les 30 jours. Définitif.
export async function effacerDeLaCorbeille(id: string): Promise<{ error?: string }> {
  const ctx = await element(id);
  if ("error" in ctx) return { error: ctx.error };
  const { supabase, ligne } = ctx;
  if (!(await effacerFichiersCorbeille(supabase, ligne.fichiers))) return { error: "Les fichiers n'ont pas pu être effacés. Réessaie." };
  const { error } = await supabase.from("corbeille").delete().eq("id", id);
  if (error) return { error: "L'élément n'a pas pu être effacé." };
  return {};
}
