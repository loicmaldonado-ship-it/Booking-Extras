import { NextResponse, type NextRequest } from "next/server";
import { passageNotifsEquipe } from "@/lib/push/equipe";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

// Tâche planifiée Vercel (chaque minute) : notifications sur les téléphones de l'équipe. Elle ne rend que des nombres.
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Non autorisé." }, { status: 401 });
  }
  try {
    return NextResponse.json({ ok: true, ...(await passageNotifsEquipe()) });
  } catch (e) {
    console.error("[notifs-telephone]", e instanceof Error ? e.message : "erreur");
    return NextResponse.json({ error: "Passage impossible." }, { status: 500 });
  }
}
