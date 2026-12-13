import { nomComplet } from "@/lib/noms";
import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isOwner } from "@/lib/auth/owner";

export type CurrentProfile = {
  id: string;
  email: string | null;
  nom: string | null;
  prenom: string | null;
  telephone: string | null;
  role: "chef" | "assistant";
  avatarUrl: string | null;
  // Fiche membre complète (photo, email, nom, prénom, téléphone) —
  // obligatoire pour les cheffes, voir /mon-compte et AppShell.
  profileComplete: boolean;
  // null = accès complet à toutes les sections (défaut historique) — voir
  // src/lib/auth/sections.ts. Sans effet pour les comptes "chef".
  sectionsAutorisees: string[] | null;
  // Compte propriétaire (voir src/lib/auth/owner.ts) — accès à tout, toutes
  // les chef·fes confondues.
  isOwner: boolean;
  // Groupe de partage des fiches comédien·nes — deux chef·fes avec le même
  // comedienPoolId voient les mêmes fiches comédien·nes ; null = pool
  // personnel (son propre id sert alors de clé). Voir
  // src/lib/figurants/comedien-privacy.ts.
  comedienPoolId: string | null;
  // Parcourir librement la Base Profils et révoquer l'accès d'un compte
  // candidat·e (Loïc, Mathieu, Eléa) — voir aAccesComplet.
  accesComplet: boolean;
};

const LAST_SEEN_THROTTLE_MS = 5 * 60 * 1000;

// "nom" contenait le nom complet avant la fiche membre (prenom/nom
// séparés) — reste utilisable tel quel pour les profils pas encore migrés
// (assistant·es notamment, pas soumis à l'obligation de fiche complète).
export function profileDisplayName(p: { prenom?: string | null; nom: string | null; email: string | null }): string | null {
  if (p.prenom && p.nom) return nomComplet(p);
  return p.nom || p.email;
}

// Mémorisé le temps d'un rendu de page (cache de React, sans effet dans une
// action serveur) : le layout, la page et chaque vérification d'accès
// l'appelaient chacun, soit deux allers-retours réseau (auth + profil) de
// plus à chaque fois.
export const getCurrentProfile = cache(async (): Promise<CurrentProfile | null> => {
  const supabase = await createServerSupabaseClient();
  // Jeton vérifié sur place (getClaims), puis session + fiche du compte en une requête (session_equipe, migration
  // 20261209000002) — même vérification que le contrôle d'entrée (src/middleware.ts). Avant : getUser (appel au
  // service d'authentification), staff_session_is_current, puis profiles, à la suite.
  const { data: claimsData } = await supabase.auth.getClaims();
  if (typeof claimsData?.claims?.sub !== "string") return null;
  // Vitesse (12/12/2026) : les projets de ce compte sont demandés EN MÊME TEMPS que la vérification de session, au
  // lieu d'attendre sa réponse — un aller-retour de moins avant chaque page. Le jeton vient d'être vérifié (signature
  // et date) ; si la session est refusée juste après, la liste n'est jamais utilisée.
  const projetsDemandes = liensProjetsDe(claimsData.claims.sub);
  projetsDemandes.catch(() => {}); // session refusée ensuite : personne ne lira cette réponse, pas d'erreur orpheline
  const { data: etat, error: sessionError } = await supabase.rpc("session_equipe");
  if (sessionError || !etat) return null;
  const profile = etat as {
    id: string | null;
    email: string | null;
    nom: string | null;
    prenom: string | null;
    telephone: string | null;
    role: string;
    avatar_storage_path: string | null;
    last_seen_at: string | null;
    sections_autorisees: string[] | null;
    is_owner: boolean;
    comedien_pool_id: string | null;
    acces_complet: boolean;
  };
  if (!profile.id) return null;
  const user = { email: profile.email };

  // Présence équipe (Équipe / Admin) : dernière activité mise à jour ici,
  // avec le même throttle applicatif que getCurrentFigurant() — ce point
  // s'exécute à chaque page (racine du layout), pas besoin d'un heartbeat
  // client dédié.
  const lastSeen = profile.last_seen_at ? new Date(profile.last_seen_at) : null;
  if (!lastSeen || Date.now() - lastSeen.getTime() > LAST_SEEN_THROTTLE_MS) {
    await supabase.from("profiles").update({ last_seen_at: new Date().toISOString() }).eq("id", profile.id);
  }

  const avatarUrl = profile.avatar_storage_path
    ? supabase.storage.from("profile-avatars").getPublicUrl(profile.avatar_storage_path).data.publicUrl
    : null;

  const fiche: CurrentProfile = {
    id: profile.id,
    email: user.email ?? null,
    nom: profile.nom,
    prenom: profile.prenom,
    telephone: profile.telephone,
    role: profile.role as "chef" | "assistant",
    avatarUrl,
    profileComplete: !!(avatarUrl && user.email && profile.nom && profile.prenom && profile.telephone),
    sectionsAutorisees: profile.sections_autorisees,
    isOwner: profile.is_owner,
    comedienPoolId: profile.comedien_pool_id,
    accesComplet: profile.acces_complet,
  };
  liensDejaDemandes.set(fiche, projetsDemandes);
  return fiche;
});

// Projets possédés et projets où le compte est invité, en deux lectures lancées ensemble.
type LiensProjets = { possedes: string[]; invites: string[] };
function liensProjetsDe(profileId: string): Promise<LiensProjets> {
  const admin = createAdminClient();
  return Promise.all([
    admin.from("projets").select("id").eq("owner_id", profileId),
    admin.from("projet_membres").select("projet_id").eq("profile_id", profileId),
  ]).then(([{ data: owned }, { data: membre }]) => ({
    possedes: (owned ?? []).map((p) => p.id as string),
    invites: (membre ?? []).map((m) => m.projet_id as string),
  }));
}
// Lecture déjà lancée par getCurrentProfile pour cette fiche (valable aussi dans une action serveur, où le cache de
// React ne mémorise rien) : getAccessibleProjetIds la reprend au lieu de reposer la question.
const liensDejaDemandes = new WeakMap<CurrentProfile, Promise<LiensProjets>>();

// Liste ce que ce profil voit dans ses propres listes/pickers (Projets,
// Base Profils, Bookings, Casting...) : pour une chef·fe (y compris le
// compte propriétaire), les projets qu'elle possède + ceux partagés avec
// elle ; pour un·e assistant·e, seulement ceux où elle a été invitée. Le
// compte propriétaire ne voit les projets des autres chef·fes que dans
// /admin, pas mélangés à ses propres listes — voir requireProjetAccess/
// checkProjetAccess pour l'accès direct (par id) qui, lui, reste illimité
// pour le compte propriétaire.
//
// Mode support (compte propriétaire seulement, voir /admin/support) : les
// listes montrent alors les projets de la cheffe choisie à la place des
// siens, pour voir le site exactement comme elle le voit, sans mélange.
export async function getAccessibleProjetIds(profile: CurrentProfile): Promise<string[] | null> {
  const supportChefId = await getSupportChefId(profile);
  if (supportChefId) return accessibleProjetIdsFor(supportChefId, "chef");
  const dejaDemandes = liensDejaDemandes.get(profile);
  if (dejaDemandes) return idsAccessibles(await dejaDemandes, profile.role);
  return accessibleProjetIdsFor(profile.id, profile.role);
}

// Chef·fe : ses projets + ceux partagés avec elle ; assistant·e : seulement ceux où elle a été invitée.
function idsAccessibles(liens: LiensProjets, role: CurrentProfile["role"]): string[] {
  return role === "chef" ? Array.from(new Set([...liens.possedes, ...liens.invites])) : liens.invites;
}

export const SUPPORT_COOKIE = "support_chef_id";

// Cheffe suivie en mode support, pour le bandeau affiché sur chaque page.
export const getSupportChef = cache(async (): Promise<{ id: string; nom: string } | null> => {
  const profile = await getCurrentProfile();
  const id = await getSupportChefId(profile);
  if (!id) return null;
  const { data } = await createAdminClient()
    .from("profiles")
    .select("nom, prenom, email, role")
    .eq("id", id)
    .maybeSingle();
  if (!data || data.role !== "chef") return null;
  return { id, nom: profileDisplayName(data) ?? data.email ?? "cheffe" };
});

// Id de la cheffe dont le compte propriétaire regarde l'espace, ou null.
export async function getSupportChefId(profile: CurrentProfile | null): Promise<string | null> {
  if (!isOwner(profile)) return null;
  const id = (await cookies()).get(SUPPORT_COOKIE)?.value ?? null;
  return id && id !== profile!.id ? id : null;
}

const accessibleProjetIdsFor = cache(async (profileId: string, role: CurrentProfile["role"]): Promise<string[]> =>
  idsAccessibles(await liensProjetsDe(profileId), role)
);

// À appeler dans chaque page de détail/édition d'une ressource rattachée à
// un projet (booking, annonce, candidature, essayage...), une fois son
// projet_id connu — sans ça, un·e assistant·e non connecté à ce projet
// pouvait ouvrir la page en devinant/collant l'URL, même si les listes
// elles-mêmes sont bien filtrées. 404 plutôt qu'un message d'erreur, pour ne
// pas confirmer que la ressource existe.
export async function requireProjetAccess(projetId: string | null | undefined): Promise<void> {
  const profile = await getCurrentProfile();
  if (!profile) notFound();
  if (!projetId) return;
  if (isOwner(profile)) return;
  const accessibleIds = await getAccessibleProjetIds(profile);
  if (accessibleIds !== null && !accessibleIds.includes(projetId)) notFound();
}

// Même vérification que requireProjetAccess, mais pour les Server Actions
// (créer/modifier/supprimer) plutôt que pour le rendu d'une page — notFound()
// n'a pas de sens hors page, donc on retourne un message d'erreur exploitable
// par l'appelant (`if (err) return { error: err }`) au lieu de rediriger.
// Sans projetId fourni, l'action n'est pas rattachée à un projet précis : pas
// de vérification (comportement identique à requireProjetAccess).
export async function checkProjetAccess(projetId: string | null | undefined): Promise<string | null> {
  const profile = await getCurrentProfile();
  if (!profile) return "Non autorisé.";
  if (!projetId) return null;
  if (isOwner(profile)) return null;
  const accessibleIds = await getAccessibleProjetIds(profile);
  if (accessibleIds !== null && !accessibleIds.includes(projetId)) return "Accès non autorisé à ce projet.";
  return null;
}

// Réservé à la personne cheffe — la seule à avoir un accès illimité à tous
// les projets (voir getAccessibleProjetIds). À utiliser pour les actions
// sensibles sans projet précis à vérifier (créer un projet, inviter/révoquer
// un accès, RGPD...). Lève une erreur — pensé pour les actions qui
// n'utilisent pas déjà le pattern `{ error }`.
export async function requireChef(): Promise<CurrentProfile> {
  const profile = await getCurrentProfile();
  if (!profile || profile.role !== "chef") {
    throw new Error("Réservé au·à la chef·fe.");
  }
  return profile;
}

// Safe to spread into a Supabase `.in("id", ...)` filter even when the list
// is empty — an empty `.in()` would otherwise match nothing predictably
// across drivers, so this guarantees a no-match sentinel instead.
export function idsOrNone(ids: string[]) {
  return ids.length > 0 ? ids : ["00000000-0000-0000-0000-000000000000"];
}
