import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { idsOrNone } from "@/lib/auth/session";

// Trace « 🎬 Envoyé·e dans … » sur les petites cartes : castings des projets en cours accessibles, chargés en une
// requête par lot de profils (pas une par carte).
export async function tracesCasting(figurantIds: string[], accessibles: string[] | null): Promise<Map<string, string[]>> {
  const traces = new Map<string, string[]>();
  const ids = [...new Set(figurantIds)];
  const supabase = createAdminClient();
  for (let i = 0; i < ids.length; i += 300) {
    let requete = supabase
      .from("casting_entries")
      .select("figurant_id, projets!inner(nom, archive), casting_roles(nom)")
      .in("figurant_id", ids.slice(i, i + 300))
      .eq("projets.archive", false)
      .order("created_at", { ascending: false });
    if (accessibles !== null) requete = requete.in("projet_id", idsOrNone(accessibles));
    const { data } = await requete.returns<{ figurant_id: string; projets: { nom: string } | null; casting_roles: { nom: string } | null }[]>();
    for (const e of data ?? []) {
      const texte = [e.projets?.nom, e.casting_roles?.nom].filter(Boolean).join(" · ");
      if (texte) traces.set(e.figurant_id, [...(traces.get(e.figurant_id) ?? []), texte]);
    }
  }
  return traces;
}
