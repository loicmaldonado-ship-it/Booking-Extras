"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkProjetAccess } from "@/lib/auth/session";
import { geocoderLieu } from "@/lib/geo/geocode";
import type { AnnonceStatut } from "./types";
import {
  normalizeAfficheCouleur,
  normalizeAffichePolice,
  normalizeAffichePoliceCorps,
  normalizeAfficheTaille,
} from "./affiche";

function str(fd: FormData, key: string): string | null {
  const v = fd.get(key);
  if (typeof v !== "string" || v.trim() === "") return null;
  return v.trim();
}

const TYPES_CIBLAGE_LIEU = ["Figurant", "Silhouette", "Silhouette parlante"];

function buildAnnoncePayload(fd: FormData) {
  const limiteRaw = str(fd, "limite_candidatures");
  const typesCachet = fd.getAll("types_cachet").map(String);
  // Ciblage par lieu : option réservée aux annonces figurant·es / silhouettes.
  const ciblageLieu = fd.get("ciblage_lieu") === "on" && typesCachet.some((t) => TYPES_CIBLAGE_LIEU.includes(t));
  const rayon = Math.round(Number(str(fd, "lieu_decor_rayon_km")));
  return {
    ciblage_lieu: ciblageLieu,
    lieu_decor: ciblageLieu ? str(fd, "lieu_decor") : null,
    lieu_decor_rayon_km: Number.isFinite(rayon) && rayon >= 1 && rayon <= 1000 ? rayon : 100,
    projet_id: str(fd, "projet_id") ?? "",
    titre: str(fd, "titre") ?? "",
    date_recherchee: str(fd, "date_recherchee"),
    lieu: str(fd, "lieu"),
    statut: (str(fd, "statut") ?? "ouverte") as AnnonceStatut,
    description: str(fd, "description"),
    ouverte_mineurs: fd.get("ouverte_mineurs") === "on",
    bande_demo_obligatoire: fd.get("bande_demo_obligatoire") === "on",
    myrole_obligatoire: fd.get("myrole_obligatoire") === "on",
    demande_vehicule: fd.get("demande_vehicule") === "on",
    vip: fd.get("vip") === "on",
    limite_candidatures: limiteRaw ? Number(limiteRaw) : null,
    types_cachet: typesCachet,
    affiche_couleur: normalizeAfficheCouleur(str(fd, "affiche_couleur")),
    affiche_police: normalizeAffichePolice(str(fd, "affiche_police")),
    affiche_couleur_titre: normalizeAfficheCouleur(str(fd, "affiche_couleur_titre")),
    affiche_police_corps: normalizeAffichePoliceCorps(str(fd, "affiche_police_corps")),
    affiche_couleur_corps: normalizeAfficheCouleur(str(fd, "affiche_couleur_corps")),
    affiche_taille_corps: normalizeAfficheTaille(str(fd, "affiche_taille_corps")),
  };
}

// Position du lieu du décor : à recalculer à chaque enregistrement (le lieu a pu changer). Renvoie un message si le
// lieu demandé est introuvable, plutôt que d'enregistrer un ciblage qui ne marcherait jamais.
async function positionDuDecor(
  payload: ReturnType<typeof buildAnnoncePayload>
): Promise<{ lieu_decor_lat: number | null; lieu_decor_lng: number | null } | { error: string }> {
  if (!payload.ciblage_lieu) return { lieu_decor_lat: null, lieu_decor_lng: null };
  if (!payload.lieu_decor) return { error: "Indique le lieu du décor (adresse ou code postal) pour cibler par lieu." };
  const point = await geocoderLieu(payload.lieu_decor);
  if (!point) return { error: "Lieu du décor introuvable : vérifie le code postal ou l'adresse." };
  return { lieu_decor_lat: point.lat, lieu_decor_lng: point.lng };
}

export async function createAnnonce(_prevState: unknown, formData: FormData) {
  const payload = buildAnnoncePayload(formData);
  if (!payload.titre || !payload.projet_id) {
    return { error: "Le titre et le projet sont obligatoires." };
  }
  const accessError = await checkProjetAccess(payload.projet_id);
  if (accessError) return { error: accessError };

  const decor = await positionDuDecor(payload);
  if ("error" in decor) return { error: decor.error };
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("annonces")
    // Née masquée : l'équipe la prépare, puis « Mettre en ligne » depuis la page de l'annonce.
    .insert({ ...payload, ...decor, en_ligne: false })
    .select("id")
    .single();

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/annonces");
  redirect(`/annonces/${data.id}`);
}

export async function updateAnnonce(
  id: string,
  _prevState: unknown,
  formData: FormData
) {
  const payload = buildAnnoncePayload(formData);
  if (!payload.titre || !payload.projet_id) {
    return { error: "Le titre et le projet sont obligatoires." };
  }
  const accessError = await checkProjetAccess(payload.projet_id);
  if (accessError) return { error: accessError };

  const supabase = createAdminClient();
  const { data: existing, error: lookupError } = await supabase.from("annonces").select("projet_id").eq("id", id).maybeSingle();
  if (lookupError || !existing) return { error: "Impossible de vérifier cette annonce." };
  const existingAccessError = await checkProjetAccess(existing.projet_id);
  if (existingAccessError) return { error: existingAccessError };
  const decor = await positionDuDecor(payload);
  if ("error" in decor) return { error: decor.error };
  const { error } = await supabase.from("annonces").update({ ...payload, ...decor }).eq("id", id);

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/annonces");
  revalidatePath(`/annonces/${id}`);
  // Modifiée depuis ses candidatures : on y revient (seule adresse acceptée, pour ne pas servir de redirection ouverte).
  const retour = String(formData.get("retour") ?? "");
  redirect(retour === `/candidatures?annonce_id=${id}` ? retour : `/annonces/${id}`);
}

export async function deleteAnnonce(id: string) {
  const supabase = createAdminClient();
  const { data: existing, error: lookupError } = await supabase.from("annonces").select("projet_id").eq("id", id).maybeSingle();
  if (lookupError || !existing) throw new Error("Impossible de vérifier cette annonce.");
  const accessError = await checkProjetAccess(existing.projet_id);
  if (accessError) throw new Error(accessError);
  const { error } = await supabase.from("annonces").delete().eq("id", id);
  if (error) throw new Error("Impossible de supprimer cette annonce.");
  revalidatePath("/annonces");
  redirect("/annonces");
}

// Mettre en ligne / masquer : une annonce masquée n'apparaît nulle part côté public et son lien n'accepte pas de
// candidature (le statut ouverte / fermée reste indépendant).
export async function setAnnonceEnLigne(id: string, enLigne: boolean): Promise<{ error?: string }> {
  const supabase = createAdminClient();
  const { data: existing, error: lookupError } = await supabase.from("annonces").select("projet_id").eq("id", id).maybeSingle();
  if (lookupError || !existing) return { error: "Impossible de vérifier cette annonce." };
  const accessError = await checkProjetAccess(existing.projet_id);
  if (accessError) return { error: accessError };
  const { error } = await supabase.from("annonces").update({ en_ligne: !!enLigne }).eq("id", id);
  if (error) return { error: "Impossible de modifier la visibilité de cette annonce." };
  revalidatePath("/annonces");
  revalidatePath(`/annonces/${id}`);
  revalidatePath("/");
  return {};
}

export async function toggleAnnonceStatut(id: string, statut: AnnonceStatut) {
  const supabase = createAdminClient();
  const { data: existing, error: lookupError } = await supabase.from("annonces").select("projet_id").eq("id", id).maybeSingle();
  if (lookupError || !existing) throw new Error("Impossible de vérifier cette annonce.");
  const accessError = await checkProjetAccess(existing.projet_id);
  if (accessError) throw new Error(accessError);
  const { error } = await supabase.from("annonces").update({ statut }).eq("id", id);
  if (error) throw new Error("Impossible de modifier le statut de cette annonce.");
  revalidatePath("/annonces");
  revalidatePath(`/annonces/${id}`);
}
