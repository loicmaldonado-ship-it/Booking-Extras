import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";
import type { GenreCorbeille } from "./regles";

type Admin = ReturnType<typeof createAdminClient>;
export type FichiersCorbeille = { bucket: string; chemins: string[] }[];

// Copie dans la corbeille ce qui va être supprimé (les lignes `ids` de `table` et tout ce qui part avec elles).
// À appeler juste AVANT la suppression ; si la suppression échoue ensuite, oublierCorbeille() retire la copie.
// `fichiers` : fichiers que la suppression effaçait jusqu'ici tout de suite — ils sont gardés avec la copie et ne
// partent qu'à la purge (30 jours) ou sur « Effacer définitivement ».
export async function mettreALaCorbeille(
  supabase: Admin,
  element: {
    genre: GenreCorbeille;
    projetId: string | null;
    table: string;
    ids: string[];
    titre: string;
    detail?: string | null;
    fichiers?: FichiersCorbeille;
    // Tables à ne pas copier (ex. pièces jointes d'une journée : leurs fichiers sont nettoyés chaque nuit).
    sauf?: string[];
    auteurId: string | null;
  }
): Promise<{ id?: string; error?: string }> {
  const { data: contenu, error: copieError } = await supabase.rpc("corbeille_capturer", { p_table: element.table, p_ids: element.ids });
  if (copieError || !contenu) return { error: "La copie de sécurité n'a pas pu être faite." };
  const copie = contenu as { groupes?: { t: string; l: unknown[] }[]; liens?: unknown[] };
  // Plus rien à copier (déjà supprimé ailleurs) : pas de ligne vide dans la corbeille.
  if (!copie.groupes || copie.groupes.length === 0) return {};
  if (element.sauf?.length) copie.groupes = copie.groupes.filter((g, i) => i === 0 || !element.sauf!.includes(g.t));
  const { data, error } = await supabase
    .from("corbeille")
    .insert({
      genre: element.genre,
      projet_id: element.projetId,
      titre: element.titre.slice(0, 200),
      detail: element.detail ?? null,
      contenu: copie,
      fichiers: (element.fichiers ?? []).filter((f) => f.chemins.length > 0),
      supprime_par: element.auteurId,
    })
    .select("id")
    .single<{ id: string }>();
  if (error || !data) return { error: "La copie de sécurité n'a pas pu être enregistrée." };
  return { id: data.id };
}

// La suppression n'a finalement pas eu lieu : la copie n'a pas de raison d'être.
export async function oublierCorbeille(supabase: Admin, id: string | undefined): Promise<void> {
  if (id) await supabase.from("corbeille").delete().eq("id", id);
}

// Efface les fichiers gardés avec une copie. Faux si un bucket a refusé (la copie est alors gardée pour réessayer).
export async function effacerFichiersCorbeille(supabase: Admin, fichiers: unknown): Promise<boolean> {
  let ok = true;
  for (const f of Array.isArray(fichiers) ? (fichiers as FichiersCorbeille) : []) {
    if (!f || typeof f.bucket !== "string" || !Array.isArray(f.chemins)) continue;
    for (let i = 0; i < f.chemins.length; i += 500) {
      const { error } = await supabase.storage.from(f.bucket).remove(f.chemins.slice(i, i + 500));
      if (error) ok = false;
    }
  }
  return ok;
}
