import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { CleAptitude } from "@/lib/figurants/aptitudes";

// Valeurs présentes dans la Base Profils, avec le nombre de profils, pour les menus de recherche (fonction SQL
// valeurs_aptitudes, migration 20261209000003).
export type ValeursAptitudes = Record<CleAptitude, { valeur: string; nombre: number }[]>;

export async function getValeursAptitudes(): Promise<ValeursAptitudes> {
  const vide: ValeursAptitudes = { langues: [], sports: [], aptitudes: [] };
  const { data, error } = await createAdminClient().rpc("valeurs_aptitudes");
  if (error || !data || typeof data !== "object") return vide;
  const lire = (liste: unknown) =>
    Array.isArray(liste)
      ? liste
          .filter((x): x is [string, number] => Array.isArray(x) && typeof x[0] === "string" && typeof x[1] === "number")
          .map(([valeur, nombre]) => ({ valeur, nombre }))
          .sort((a, b) => a.valeur.localeCompare(b.valeur, "fr"))
      : [];
  const d = data as Record<string, unknown>;
  return { langues: lire(d.langues), sports: lire(d.sports), aptitudes: lire(d.aptitudes) };
}
