import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { insertFigurantPhoto } from "@/lib/figurants/photos";

// Profil envoyé par un agent → fiche de la base privée de comédien·nes + entrée dans le rôle (statut « proposé »).
// Depuis le 08/12/2026 (demande de Loïc), c'est fait dès que l'agent envoie le profil : la personne apparaît tout de
// suite dans le Casting, comme une fiche sans coordonnées avec celles de l'agent. La boîte de réception reste comme
// suivi (retenir / refuser, import des photos de sa page, retour par mail à l'agent).

type Admin = ReturnType<typeof createAdminClient>;
const BUCKET = "agent-propositions";

export const COLONNES_PROPOSITION =
  "id, projet_id, agent_id, role_id, entry_id, prenom, nom, age, taille, lien_page, lien_bande_demo, note, photos, photos_sur_fiche, statut, created_at, casting_agents(nom, agence, email, agents(nom, agence, email, telephone)), casting_roles(nom, mode, photo_labels)";

export type PropositionLigne = {
  id: string;
  projet_id: string;
  agent_id: string;
  role_id: string;
  entry_id: string | null;
  prenom: string;
  nom: string;
  age: string | null;
  taille: string | null;
  lien_page: string | null;
  lien_bande_demo: string | null;
  note: string | null;
  photos: string[];
  photos_sur_fiche: string[];
  statut: string;
  created_at: string;
  casting_agents: {
    nom: string;
    agence: string | null;
    email: string | null;
    agents: { nom: string; agence: string | null; email: string | null; telephone: string | null } | null;
  } | null;
  casting_roles: { nom: string; mode: "selftape" | "presentiel"; photo_labels: string[] } | null;
};

export type RoleCible = { id: string; nom: string; mode: "selftape" | "presentiel"; photo_labels: string[] };

const normaliser = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toLowerCase();

export async function lireProposition(supabase: Admin, propositionId: string) {
  const { data } = await supabase.from("casting_propositions_agents").select(COLONNES_PROPOSITION).eq("id", propositionId).maybeSingle<PropositionLigne>();
  return data;
}

/** Équipe (base privée) du projet : celle de sa ou son propriétaire. */
async function poolDuProjet(supabase: Admin, projetId: string): Promise<string | null> {
  const { data: projet } = await supabase.from("projets").select("owner_id").eq("id", projetId).maybeSingle();
  if (!projet?.owner_id) return null;
  const { data: proprio } = await supabase.from("profiles").select("id, comedien_pool_id").eq("id", projet.owner_id).maybeSingle();
  return proprio ? (proprio.comedien_pool_id ?? proprio.id) : null;
}

/**
 * Crée (ou reprend, même nom dans la base privée) la fiche de la personne, la met dans le rôle et y range les liens
 * de sa page et de sa bande démo. Les coordonnées sont celles de l'agent. Les photos sont recopiées à part
 * (recopierPhotosSurFiche). `poolSecours` : équipe à utiliser si le projet n'a pas de propriétaire.
 */
export async function ficheDepuisProposition(
  supabase: Admin,
  p: PropositionLigne,
  roleCible: RoleCible,
  poolSecours: string | null = null
): Promise<{ error?: string; figurantId?: string; entryId?: string }> {
  const poolId = (await poolDuProjet(supabase, p.projet_id)) ?? poolSecours;
  if (!poolId) return { error: "Équipe du projet introuvable." };

  // Même nom déjà dans cette base : on reprend la fiche plutôt que d'en créer une seconde.
  const { data: candidats } = await supabase
    .from("figurants")
    .select("id, nom, prenom, agent_nom, agent_agence, agent_email, agent_telephone, taille_cm")
    .eq("est_comedien", true)
    .eq("comedien_pool_id", poolId)
    .ilike("nom", p.nom.replace(/[\\%_]/g, "\\$&"));
  const existante = (candidats ?? []).find((f) => normaliser(f.prenom) === normaliser(p.prenom) && normaliser(f.nom) === normaliser(p.nom));

  // Coordonnées de l'agent : celles de la base commune si le lien y est rattaché (plus à jour), sinon celles du lien.
  const lien = p.casting_agents;
  const base = lien?.agents ?? null;
  const agent = lien ? { nom: base?.nom ?? lien.nom, agence: base?.agence ?? lien.agence, email: base?.email ?? lien.email, telephone: base?.telephone ?? null } : null;
  const taille = parseInt((p.taille ?? "").replace(/[^\d]/g, ""), 10);
  const tailleCm = Number.isFinite(taille) && taille >= 80 && taille <= 250 ? taille : null;

  let figurantId: string;
  if (existante) {
    figurantId = existante.id;
    // On complète seulement ce qui manque, sans écraser ce que tu avais déjà saisi.
    const maj: Record<string, string | number> = {};
    if (!existante.agent_nom && agent?.nom) maj.agent_nom = agent.nom;
    if (!existante.agent_agence && agent?.agence) maj.agent_agence = agent.agence;
    if (!existante.agent_email && agent?.email) maj.agent_email = agent.email;
    if (!existante.agent_telephone && agent?.telephone) maj.agent_telephone = agent.telephone;
    if (!existante.taille_cm && tailleCm) maj.taille_cm = tailleCm;
    if (Object.keys(maj).length > 0) await supabase.from("figurants").update(maj).eq("id", figurantId);
  } else {
    const { data: creee, error } = await supabase
      .from("figurants")
      .insert({
        prenom: p.prenom,
        nom: p.nom,
        est_comedien: true,
        comedien_pool_id: poolId,
        confirme: true,
        cree_via_casting: true,
        agent_nom: agent?.nom ?? null,
        agent_agence: agent?.agence ?? null,
        agent_email: agent?.email ?? null,
        agent_telephone: agent?.telephone ?? null,
        taille_cm: tailleCm,
      })
      .select("id")
      .single();
    if (error || !creee) return { error: error?.message ?? "Création du profil impossible." };
    figurantId = creee.id;
  }

  // Le profil entre dans le rôle ; l'origine et les infos de l'agent vont dans ses notes.
  const notes = [`Proposé par ${agent?.nom ?? "un agent"}${agent?.agence ? ` (${agent.agence})` : ""}`, p.age ? `Âge : ${p.age}` : null, p.note || null]
    .filter(Boolean)
    .join("\n");
  let entryId: string;
  const { data: dejaLa } = await supabase.from("casting_entries").select("id, notes").eq("role_id", roleCible.id).eq("figurant_id", figurantId).maybeSingle();
  if (dejaLa) {
    entryId = dejaLa.id;
    await supabase.from("casting_entries").update({ notes: [dejaLa.notes, notes].filter(Boolean).join("\n\n") }).eq("id", entryId);
  } else {
    const { data: entree, error } = await supabase
      .from("casting_entries")
      .insert({ projet_id: p.projet_id, role_id: roleCible.id, figurant_id: figurantId, mode: roleCible.mode, notes, origine: "agent" })
      .select("id")
      .single();
    if (error || !entree) return { error: error?.message ?? "Entrée dans le rôle impossible." };
    entryId = entree.id;
  }

  // Liens vers sa page de comédien et sa bande démo (affichés sur la carte du Casting).
  const liens = [
    p.lien_page ? { label: "Page comédien·ne", url: p.lien_page } : null,
    p.lien_bande_demo ? { label: "Bande démo", url: p.lien_bande_demo } : null,
  ].filter((l): l is { label: string; url: string } => !!l);
  for (const l of liens) {
    const { data: deja } = await supabase.from("figurant_liens").select("id").eq("figurant_id", figurantId).eq("url", l.url).maybeSingle();
    if (!deja) await supabase.from("figurant_liens").insert({ figurant_id: figurantId, ...l });
  }

  await supabase.from("casting_propositions_agents").update({ entry_id: entryId, role_id: roleCible.id }).eq("id", p.id);
  return { figurantId, entryId };
}

/**
 * Recopie sur la fiche, rattachées à l'entrée du rôle, les photos de la proposition qui n'y sont pas encore (envoyées
 * par l'agent ou importées de sa page). Les fichiers de la proposition restent jusqu'à la décision (aperçu dans la
 * boîte de réception) ; `photos_sur_fiche` évite tout doublon.
 */
// `photos_sur_fiche` : « chemin » de la proposition, suivi depuis le 08/12 de « #id » de la photo créée sur la fiche
// (pour retirer aussi cette copie quand la photo est retirée de la proposition).
export function cheminsSurFiche(liste: string[] | null | undefined): Set<string> {
  return new Set((liste ?? []).map((s) => s.split("#")[0]));
}

export function idPhotoSurFiche(liste: string[] | null | undefined, chemin: string): string | null {
  const ligne = (liste ?? []).find((s) => s.split("#")[0] === chemin);
  return ligne?.split("#")[1] || null;
}

export async function recopierPhotosSurFiche(supabase: Admin, propositionId: string): Promise<{ error?: string; ajoutees: number }> {
  const p = await lireProposition(supabase, propositionId);
  if (!p?.entry_id) return { ajoutees: 0 };
  const { data: entree } = await supabase.from("casting_entries").select("figurant_id, role_id, casting_roles(photo_labels)").eq("id", p.entry_id).maybeSingle<{
    figurant_id: string;
    role_id: string;
    casting_roles: { photo_labels: string[] | null } | null;
  }>();
  if (!entree) return { ajoutees: 0 };
  const etiquettes = entree.casting_roles?.photo_labels ?? [];
  const faites = [...(p.photos_sur_fiche ?? [])];
  const deja = cheminsSurFiche(faites);
  let ajoutees = 0;
  let erreur = false;
  for (const chemin of p.photos) {
    if (deja.has(chemin)) continue;
    const { data: blob } = await supabase.storage.from(BUCKET).download(chemin);
    if (!blob) {
      erreur = true;
      continue;
    }
    const nomFichier = chemin.split("/").pop() ?? "photo.jpg";
    const fichier = new File([blob], nomFichier, { type: blob.type || "image/jpeg" });
    const res = await insertFigurantPhoto(supabase, entree.figurant_id, "casting", fichier, {
      projetId: p.projet_id,
      castingEntryId: p.entry_id,
      label: etiquettes[faites.length] ?? "Photo",
    });
    if (res.error) {
      erreur = true;
      continue;
    }
    faites.push(res.id ? `${chemin}#${res.id}` : chemin);
    ajoutees++;
  }
  if (ajoutees > 0) await supabase.from("casting_propositions_agents").update({ photos_sur_fiche: faites }).eq("id", p.id);
  return erreur ? { ajoutees, error: "Certaines photos n'ont pas pu être mises sur sa fiche." } : { ajoutees };
}

/**
 * Proposition refusée alors que la personne était déjà dans le rôle : on la retire du rôle, avec les photos
 * recopiées pour ce rôle. La fiche créée pour cette seule proposition (sans compte, sans autre rôle, booking ni
 * candidature) est retirée aussi : un refus ne laisse rien dans la base privée, comme avant.
 */
export async function retirerProfilDeProposition(supabase: Admin, p: PropositionLigne): Promise<void> {
  if (!p.entry_id) return;
  const { data: entree } = await supabase.from("casting_entries").select("figurant_id, video_storage_paths").eq("id", p.entry_id).maybeSingle();
  if (!entree) return;
  const { data: photos } = await supabase.from("figurant_photos").select("id, storage_path").eq("casting_entry_id", p.entry_id);
  if (photos && photos.length > 0) {
    await supabase.from("figurant_photos").delete().in("id", photos.map((x) => x.id));
    await supabase.storage.from("figurant-photos").remove(photos.map((x) => x.storage_path));
  }
  await supabase.from("casting_entries").delete().eq("id", p.entry_id);
  if (entree.video_storage_paths?.length) await supabase.storage.from("casting-videos").remove(entree.video_storage_paths);

  const { data: f } = await supabase.from("figurants").select("id, est_comedien, acces_compte, cree_via_casting, created_at").eq("id", entree.figurant_id).maybeSingle();
  if (!f || !f.est_comedien || f.acces_compte || !f.cree_via_casting || f.created_at < p.created_at) return;
  const [autresRoles, bookings, candidatures] = await Promise.all([
    supabase.from("casting_entries").select("id", { count: "exact", head: true }).eq("figurant_id", f.id),
    supabase.from("bookings").select("id", { count: "exact", head: true }).eq("figurant_id", f.id),
    supabase.from("candidatures").select("id", { count: "exact", head: true }).eq("figurant_id", f.id),
  ]);
  if ((autresRoles.count ?? 1) > 0 || (bookings.count ?? 1) > 0 || (candidatures.count ?? 1) > 0) return;
  const { data: restantes } = await supabase.from("figurant_photos").select("storage_path").eq("figurant_id", f.id);
  await supabase.from("figurants").delete().eq("id", f.id);
  if (restantes && restantes.length > 0) await supabase.storage.from("figurant-photos").remove(restantes.map((x) => x.storage_path));
}
