import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { profilDuRelais } from "@/lib/textos/relais";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Resultat = { id?: unknown; resultat?: unknown; erreur?: unknown };

// Le relais Mac rend compte d'un lot : « cree » / « mis_a_jour » pour chaque contact rangé, ou un message d'erreur.
// Une fois traité, le contact ne garde plus que le nom et le groupe (le carnet du Mac a le reste).
export async function POST(request: Request) {
  const profileId = await profilDuRelais(request);
  if (!profileId) return NextResponse.json({ error: "Clé du relais invalide." }, { status: 401 });
  const corps = (await request.json().catch(() => null)) as { resultats?: Resultat[]; erreur?: unknown } | null;
  const resultats = Array.isArray(corps?.resultats) ? corps!.resultats.slice(0, 500) : [];
  const supabase = createAdminClient();
  const traiteLe = new Date().toISOString();

  // Erreur globale (ex. accès à Contacts refusé) : tout le lot pris repart en erreur avec ce message.
  if (typeof corps?.erreur === "string" && corps.erreur) {
    const { error } = await supabase
      .from("contacts_file")
      .update({ statut: "erreur", resultat: corps.erreur.slice(0, 300), traite_le: traiteLe, telephone: null, email: null, note: null })
      .eq("profile_id", profileId)
      .eq("statut", "pris");
    if (error) return NextResponse.json({ error: "File des contacts indisponible." }, { status: 503 });
    return NextResponse.json({ ok: true });
  }

  const groupes = new Map<string, string[]>();
  for (const r of resultats) {
    if (typeof r?.id !== "string" || !UUID.test(r.id)) continue;
    const cle =
      r.resultat === "cree" || r.resultat === "mis_a_jour"
        ? `fait|${r.resultat}`
        : `erreur|${String(r.erreur ?? "Contact non enregistré").slice(0, 300)}`;
    groupes.set(cle, [...(groupes.get(cle) ?? []), r.id]);
  }
  for (const [cle, ids] of groupes) {
    const [statut, resultat] = [cle.slice(0, cle.indexOf("|")), cle.slice(cle.indexOf("|") + 1)];
    const { error } = await supabase
      .from("contacts_file")
      .update({ statut, resultat, traite_le: traiteLe, telephone: null, email: null, note: null })
      .in("id", ids)
      .eq("profile_id", profileId)
      .eq("statut", "pris");
    if (error) return NextResponse.json({ error: "File des contacts indisponible." }, { status: 503 });
  }
  return NextResponse.json({ ok: true });
}
