import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { BUCKET_PIECES } from "@/lib/pieces/data";
import { effacerFichiersCorbeille } from "@/lib/corbeille/corbeille";
import { limiteCorbeille } from "@/lib/corbeille/regles";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Tâche planifiée Vercel (chaque nuit) : supprime les pièces jointes expirées (21 jours après leur dernier envoi)
// et leurs fichiers. Le fichier part d'abord, la ligne ensuite : un échec laisse la ligne pour le passage suivant.
// Elle vide aussi la corbeille de ce qui a plus de 30 jours.
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Non autorisé." }, { status: 401 });
  }
  const admin = createAdminClient();
  const { data: expirees, error } = await admin
    .from("pieces_jointes")
    .select("id, chemin")
    .lt("expire_le", new Date().toISOString())
    .limit(200);
  if (error) return NextResponse.json({ error: "Lecture impossible." }, { status: 500 });
  if (expirees && expirees.length > 0) {
    const { error: storageError } = await admin.storage.from(BUCKET_PIECES).remove(expirees.map((p) => p.chemin));
    if (storageError) return NextResponse.json({ error: "Suppression des fichiers impossible." }, { status: 500 });
    const { error: deleteError } = await admin.from("pieces_jointes").delete().in("id", expirees.map((p) => p.id));
    if (deleteError) return NextResponse.json({ error: "Suppression impossible." }, { status: 500 });
  }
  // Fichiers dont la ligne a disparu (modèle, journée ou projet supprimé) : à effacer aussi.
  const { data: orphelins } = await admin.rpc("pieces_fichiers_orphelins");
  const noms = (orphelins ?? []) as string[];
  if (noms.length > 0) await admin.storage.from(BUCKET_PIECES).remove(noms);
  // Corbeille de 30 jours : les copies périmées partent avec leurs fichiers (vidéos d'un rôle supprimé…). Les fichiers
  // d'abord, la ligne ensuite : un échec laisse la copie pour le passage suivant.
  let corbeille = 0;
  const { data: perimees } = await admin
    .from("corbeille")
    .select("id, fichiers")
    .lte("supprime_le", limiteCorbeille(new Date()))
    .limit(100);
  for (const copie of perimees ?? []) {
    if (!(await effacerFichiersCorbeille(admin, copie.fichiers))) continue;
    const { error: purgeError } = await admin.from("corbeille").delete().eq("id", copie.id);
    if (!purgeError) corbeille += 1;
  }
  return NextResponse.json({ ok: true, supprimees: expirees?.length ?? 0, orphelins: noms.length, corbeille });
}
