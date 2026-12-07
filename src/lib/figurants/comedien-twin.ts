import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { comedienPoolIdFor } from "@/lib/figurants/comedien-privacy";
import type { CurrentProfile } from "@/lib/auth/session";
import { echapperMotif } from "@/lib/texte/motif";

type FigurantSource = {
  prenom: string;
  nom: string;
  email: string | null;
  telephone: string | null;
  genre: string | null;
};

// Retrouve (ou crée) la fiche comédien·ne de cette personne dans le pool de
// qui envoie — pour un rôle "cachet rôle", le profil rejoint la base
// comédien·ne perso de la chef·fe (ou du groupe partagé) au lieu de rester
// rattaché à sa fiche figurant·e. La fiche figurant·e d'origine n'est
// jamais modifiée (voir la fiche "double" introduite pour Marwan) — juste
// gardée telle quelle, self-service pour la personne.
export async function findOrCreateComedienTwin(
  source: FigurantSource,
  profile: Pick<CurrentProfile, "id" | "comedienPoolId"> | null
): Promise<string | null> {
  const supabase = createAdminClient();
  const poolId = comedienPoolIdFor(profile);

  if (source.email) {
    let query = supabase.from("figurants").select("id").eq("est_comedien", true).ilike("email", echapperMotif(source.email));
    query = poolId ? query.eq("comedien_pool_id", poolId) : query.is("comedien_pool_id", null);
    const { data: existing } = await query.maybeSingle();
    if (existing) return existing.id;
  } else if (source.telephone) {
    const telephoneNormalise = source.telephone.replace(/\s+/g, "");
    let query = supabase
      .from("figurants")
      .select("id, telephone")
      .eq("est_comedien", true)
      .ilike("nom", echapperMotif(source.nom));
    query = poolId ? query.eq("comedien_pool_id", poolId) : query.is("comedien_pool_id", null);
    const { data: candidats } = await query;
    const doublon = (candidats ?? []).find((f) => f.telephone?.replace(/\s+/g, "") === telephoneNormalise);
    if (doublon) return doublon.id;
  }

  const { data: created, error } = await supabase
    .from("figurants")
    .insert({
      prenom: source.prenom,
      nom: source.nom,
      email: source.email,
      telephone: source.telephone,
      genre: source.genre,
      est_comedien: true,
      comedien_pool_id: poolId,
      confirme: true,
    })
    .select("id")
    .single();
  if (error || !created) return null;
  return created.id;
}

// Types de photos de la fiche d'origine reprises sur la fiche comédien·ne (pas le véhicule, ni les essayages ou les
// photos de casting d'autres projets).
const TYPES_REPRIS = ["portrait", "pied", "selfie", "autre"] as const;

// La fiche comédien·ne est créée sans photos : on y reprend celles de la fiche d'origine (mêmes fichiers, rien n'est
// copié dans le stockage ; un fichier ne part que quand plus aucune fiche ne s'en sert). Sans ça, un profil envoyé
// depuis une candidature arrivait dans le casting sans photo (Mathieu, 07/12/2026). Ne fait rien si la fiche
// comédien·ne a déjà des photos à elle.
export async function reprendrePhotosSurJumeau(sourceId: string, twinId: string): Promise<void> {
  if (sourceId === twinId) return;
  const supabase = createAdminClient();
  const { count } = await supabase
    .from("figurant_photos")
    .select("id", { count: "exact", head: true })
    .eq("figurant_id", twinId)
    .in("type", TYPES_REPRIS);
  if (count) return;

  const { data: photos } = await supabase
    .from("figurant_photos")
    .select("type, storage_path, created_at")
    .eq("figurant_id", sourceId)
    .in("type", TYPES_REPRIS)
    .order("created_at", { ascending: false })
    .limit(20);
  if (!photos || photos.length === 0) return;

  const { error } = await supabase
    .from("figurant_photos")
    .insert(photos.map((p) => ({ figurant_id: twinId, type: p.type, storage_path: p.storage_path, created_at: p.created_at })));
  if (error) console.error("[reprendrePhotosSurJumeau]", error.message);
}
