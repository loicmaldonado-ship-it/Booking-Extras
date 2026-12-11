import type { CurrentProfile } from "@/lib/auth/session";

// Clé de partage des fiches comédien·nes pour ce profil — son propre id
// sert de pool personnel tant qu'aucun comedienPoolId explicite n'est posé
// (voir la migration comedien_pool_isolation).
export function comedienPoolIdFor(profile: Pick<CurrentProfile, "id" | "comedienPoolId"> | null): string | null {
  if (!profile) return null;
  return profile.comedienPoolId ?? profile.id;
}

// Clause .or() à ajouter à une requête `figurants` qui liste des profils —
// sans elle, les comédien·nes gérées par une autre chef·fe (hors du même
// pool) apparaîtraient dans les listes/pickers. Retourne null pour le
// compte propriétaire (voit tout) ou sans profil — rien à filtrer.
// Une fiche comédienne sans pool est réservée au propriétaire, qui peut
// corriger son rattachement. Les profils ordinaires restent partagés après activation, y compris ceux qu'une
// autre équipe a castés dans un rôle (10/12/2026 : caster quelqu'un ne le retire plus de la base des autres).
export function comedienPoolClause(profile: CurrentProfile | null): string | null {
  if (!profile || profile.isOwner) return null;
  const poolId = comedienPoolIdFor(profile);
  return `est_comedien.eq.false,comedien_pool_id.eq.${poolId}`;
}

// Partie « rôle » d'une fiche (agent) : visible de l'équipe qui gère la personne comme comédien·ne. Une fiche
// comédien·ne sans compte est déjà privée à son équipe ; une fiche avec compte castée par une AUTRE équipe ne
// montre pas son agent ici. Jamais castée par personne : l'agent vient de la personne elle-même, il reste visible.
export function voitPartieRole(
  figurant: { est_comedien?: boolean | null; equipes_comedien?: string[] | null },
  profile: Pick<CurrentProfile, "id" | "comedienPoolId" | "isOwner"> | null
): boolean {
  if (!profile) return false;
  if (profile.isOwner || figurant.est_comedien) return true;
  const equipes = figurant.equipes_comedien ?? [];
  return equipes.length === 0 || equipes.includes(comedienPoolIdFor(profile) ?? "");
}

// Lien vers la page d'agence, posé par une proposition d'agent : il fait partie de la partie « rôle » (il dit chez
// quel agent est la personne). Les équipes qui ne voient pas l'agent ne le voient pas non plus.
export const LIEN_PAGE_COMEDIEN = "Page comédien·ne";
export function sansLienDeRole<L extends { label: string }>(liens: L[], voitRole: boolean): L[] {
  return voitRole ? liens : liens.filter((l) => l.label !== LIEN_PAGE_COMEDIEN);
}

// Fiche castée comme comédien·ne par cette équipe (badge, onglet Comédien·nes, case de la fiche).
export function estComedienDeLEquipe(
  figurant: { est_comedien?: boolean | null; equipes_comedien?: string[] | null },
  equipeId: string | null
): boolean {
  return !figurant.est_comedien && !!equipeId && (figurant.equipes_comedien ?? []).includes(equipeId);
}

// Même règle pour une liste lue par le client de service (ex. « profils de cet agent ») : null = tout voir.
export function partieRoleClause(profile: CurrentProfile | null): string | null {
  if (!profile || profile.isOwner) return null;
  const poolId = comedienPoolIdFor(profile);
  return `comedien_pool_id.eq.${poolId},and(est_comedien.eq.false,or(equipes_comedien.is.null,equipes_comedien.cs.{${poolId}}))`;
}

// Fiche telle que la voit une équipe qui n'a pas la partie « rôle » : sans l'agent.
export function sansPartieRole<T extends object>(figurant: T): T {
  return { ...figurant, agent_nom: null, agent_email: null, agent_telephone: null, agent_agence: null };
}
