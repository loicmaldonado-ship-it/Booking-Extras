import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { profilDuRelais } from "@/lib/textos/relais";

export const dynamic = "force-dynamic";

const LOT = 100;

// Le relais Mac demande les contacts à ranger dans l'app Contacts (par lots de 100). Un lot « pris » depuis plus de
// 10 min sans résultat (Mac éteint en plein rangement) est remis en file. Les lignes traitées ne gardent plus le
// téléphone, l'email ni la note, et disparaissent au bout de 7 jours ; celles jamais prises, au bout de 30 jours.
export async function POST(request: Request) {
  const profileId = await profilDuRelais(request);
  if (!profileId) return NextResponse.json({ error: "Clé du relais invalide." }, { status: 401 });
  const supabase = createAdminClient();
  const maintenant = Date.now();

  const [{ error: versionError }, { error: relanceError }] = await Promise.all([
    supabase.from("relais_textos").update({ contacts_le: new Date(maintenant).toISOString() }).eq("profile_id", profileId),
    supabase
      .from("contacts_file")
      .update({ statut: "en_attente", pris_le: null })
      .eq("profile_id", profileId)
      .eq("statut", "pris")
      .lt("pris_le", new Date(maintenant - 10 * 60_000).toISOString()),
    supabase
      .from("contacts_file")
      .delete()
      .eq("profile_id", profileId)
      .in("statut", ["fait", "erreur"])
      .lt("traite_le", new Date(maintenant - 7 * 86400_000).toISOString()),
    supabase
      .from("contacts_file")
      .delete()
      .eq("profile_id", profileId)
      .eq("statut", "en_attente")
      .lt("created_at", new Date(maintenant - 30 * 86400_000).toISOString()),
  ]);
  if (versionError || relanceError) return NextResponse.json({ error: "File des contacts indisponible." }, { status: 503 });

  const { data: suivants, error: lectureError } = await supabase
    .from("contacts_file")
    .select("id")
    .eq("profile_id", profileId)
    .eq("statut", "en_attente")
    .order("created_at")
    .limit(LOT);
  if (lectureError) return NextResponse.json({ error: "File des contacts indisponible." }, { status: 503 });
  if (!suivants || suivants.length === 0) return NextResponse.json({ contacts: [] });

  // La condition sur le statut rend la prise atomique : deux Macs ne rangent pas le même contact.
  const { data: pris, error: priseError } = await supabase
    .from("contacts_file")
    .update({ statut: "pris", pris_le: new Date(maintenant).toISOString() })
    .in(
      "id",
      suivants.map((s) => s.id)
    )
    .eq("profile_id", profileId)
    .eq("statut", "en_attente")
    .select("id, prenom, nom, telephone, email, groupe, note");
  if (priseError) return NextResponse.json({ error: "File des contacts indisponible." }, { status: 503 });
  return NextResponse.json({ contacts: pris ?? [] });
}
