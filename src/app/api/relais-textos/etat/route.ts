import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { profilDuRelais } from "@/lib/textos/relais";

export const dynamic = "force-dynamic";

// Le relais Mac signale qu'il se met en pause (Messages ne répond plus : plusieurs échecs de suite) ou qu'il
// reprend. Le site l'affiche dans « Équipe → Textos » ; les textos en attente restent en file.
export async function POST(request: Request) {
  const profileId = await profilDuRelais(request);
  if (!profileId) return NextResponse.json({ error: "Clé du relais invalide." }, { status: 401 });
  const corps = (await request.json().catch(() => null)) as { pause?: boolean; raison?: string } | null;
  if (typeof corps?.pause !== "boolean") return NextResponse.json({ error: "pause manquant" }, { status: 400 });

  const { error } = await createAdminClient()
    .from("relais_textos")
    .update(
      corps.pause
        ? { pause_depuis: new Date().toISOString(), pause_raison: String(corps.raison ?? "Messages ne répond plus").slice(0, 300) }
        : { pause_depuis: null, pause_raison: null }
    )
    .eq("profile_id", profileId);
  if (error) return NextResponse.json({ error: "État du relais indisponible." }, { status: 503 });
  return NextResponse.json({ ok: true });
}
