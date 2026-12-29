import { createAdminClient } from "@/lib/supabase/admin";
import type { CurrentProfile } from "@/lib/auth/session";
import { equipesModeles } from "@/lib/templates/equipe";
import { rangerListes, type ListeProfils } from "./listes-regles";

// Les équipes dont ce compte voit les listes, et celle où il crée les siennes — même découpage que les modèles de
// messages (cloisonnement par équipe, 18/10/2026).
export async function equipesListes(profile: CurrentProfile | null): Promise<{ lecture: string[]; ecriture: string } | null> {
  if (!profile) return null;
  const { lecture, ecriture } = await equipesModeles(profile);
  const mienne = ecriture ?? profile.id;
  return { lecture: Array.from(new Set([...lecture, mienne])), ecriture: mienne };
}

// Les listes de l'équipe, par nom, avec leur nombre de profils.
export async function listesEquipe(profile: CurrentProfile | null): Promise<ListeProfils[]> {
  const equipes = await equipesListes(profile);
  if (!equipes) return [];
  const { data } = await createAdminClient()
    .from("listes_profils")
    .select("id, nom, liste_profils_membres(count)")
    .in("equipe_id", equipes.lecture)
    .returns<{ id: string; nom: string; liste_profils_membres: { count: number }[] }[]>();
  return rangerListes((data ?? []).map((l) => ({ id: l.id, nom: l.nom, nombre: l.liste_profils_membres?.[0]?.count ?? 0 })));
}

// Parmi ces listes, celles où ce profil est rangé.
export async function listesDuProfil(figurantId: string, listes: ListeProfils[]): Promise<string[]> {
  if (listes.length === 0) return [];
  const { data } = await createAdminClient()
    .from("liste_profils_membres")
    .select("liste_id")
    .eq("figurant_id", figurantId)
    .in("liste_id", listes.map((l) => l.id))
    .returns<{ liste_id: string }[]>();
  return (data ?? []).map((m) => m.liste_id);
}

// Vrai si cette liste est à l'une des équipes du compte.
export async function listeALEquipe(profile: CurrentProfile | null, listeId: string): Promise<boolean> {
  const equipes = await equipesListes(profile);
  if (!equipes || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(listeId)) return false;
  const { data } = await createAdminClient().from("listes_profils").select("equipe_id").eq("id", listeId).maybeSingle<{ equipe_id: string }>();
  return !!data && equipes.lecture.includes(data.equipe_id);
}
