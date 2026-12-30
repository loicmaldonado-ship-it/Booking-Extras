import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { demandeTerminee } from "@/lib/textos/demande-regles";
import { profilDuRelais } from "@/lib/textos/relais";
import { enregistrerReponsesTextos, type ReponseTexto } from "@/lib/textos/reponses";

export const dynamic = "force-dynamic";

// Le relais Mac envoie les réponses texto reçues dans l'app Messages (ou une
// erreur, ex. accès à Messages pas encore autorisé sur le Mac).
export async function POST(request: Request) {
  const profileId = await profilDuRelais(request);
  if (!profileId) return NextResponse.json({ error: "Clé du relais invalide." }, { status: 401 });
  let corps: { reponses?: ReponseTexto[]; erreur?: string } = {};
  try {
    corps = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON invalide." }, { status: 400 });
  }
  const reponses = Array.isArray(corps.reponses) ? corps.reponses : [];
  const nouvelles = corps.erreur ? 0 : await enregistrerReponsesTextos(profileId, reponses);
  const supabase = createAdminClient();
  const { data: relais } = await supabase
    .from("relais_textos")
    .select("reponses_demandees_le, reponses_servies_le, reponses_nouvelles")
    .eq("profile_id", profileId)
    .maybeSingle();
  const demande = { demandeesLe: relais?.reponses_demandees_le ?? null, serviesLe: relais?.reponses_servies_le ?? null };
  await supabase
    .from("relais_textos")
    .update({
      reponses_le: new Date().toISOString(),
      reponses_erreur: corps.erreur ? String(corps.erreur).slice(0, 300) : null,
      ...(nouvelles > 0 ? { reponses_nouvelles: (relais?.reponses_nouvelles ?? 0) + nouvelles } : {}),
    })
    .eq("profile_id", profileId);
  // La demande est honorée (ou impossible : accès à Messages refusé). On n'efface que CELLE-CI : un nouveau clic
  // arrivé entre-temps garde la sienne.
  if (demande.demandeesLe && (corps.erreur || demandeTerminee(demande, reponses.length))) {
    await supabase
      .from("relais_textos")
      .update({ reponses_demandees_le: null })
      .eq("profile_id", profileId)
      .eq("reponses_demandees_le", demande.demandeesLe);
  }
  return NextResponse.json({ ok: true, nouvelles });
}
