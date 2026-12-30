import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { demandeActive } from "@/lib/textos/demande-regles";
import { profilDuRelais } from "@/lib/textos/relais";
import { numerosSuivis } from "@/lib/textos/reponses";

export const dynamic = "force-dynamic";

// Le relais Mac demande quels numéros surveiller : seules les réponses de
// ces numéros sont lues dans l'app Messages et remontées au site. Et seulement sur demande (« 📱 Relever les textos ») :
// sans clic, la liste est vide et le relais ne lit rien.
export async function POST(request: Request) {
  const profileId = await profilDuRelais(request);
  if (!profileId) return NextResponse.json({ error: "Clé du relais invalide." }, { status: 401 });
  const supabase = createAdminClient();
  const { data: relais } = await supabase
    .from("relais_textos")
    .select("reponses_demandees_le, reponses_servies_le")
    .eq("profile_id", profileId)
    .maybeSingle();
  const demande = { demandeesLe: relais?.reponses_demandees_le ?? null, serviesLe: relais?.reponses_servies_le ?? null };
  if (!demandeActive(demande, Date.now())) return NextResponse.json({ numeros: [] });
  const suivis = await numerosSuivis(profileId);
  const { error } = await supabase.from("relais_textos").update({ reponses_servies_le: new Date().toISOString() }).eq("profile_id", profileId);
  if (error) return NextResponse.json({ error: "Relève indisponible." }, { status: 503 });
  return NextResponse.json({ numeros: Array.from(suivis.keys()) });
}
