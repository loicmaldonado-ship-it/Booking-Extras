import { NextResponse, type NextRequest } from "next/server";
import { alleger, prochainesAAlleger } from "@/lib/casting/allegement";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

// Tâche planifiée Vercel (toutes les 10 min) : filet de sécurité qui allège
// les vidéos que le déclenchement immédiat n'a pas traitées (onglet fermé
// trop tôt, délai dépassé, erreur). Plusieurs vidéos par passage (17/12/2026 : plus de 500 vidéos en retard sur le
// vrai site) : on en commence une nouvelle tant que le passage a moins d'une minute — un allègement dure au plus
// 230 s, le passage reste donc sous les 300 s de la fonction.
const NOUVELLE_VIDEO_AVANT_MS = 60_000;
const VIDEOS_MAX_PAR_PASSAGE = 6;

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Non autorisé." }, { status: 401 });
  }
  const debut = Date.now();
  const chemins = await prochainesAAlleger(VIDEOS_MAX_PAR_PASSAGE);
  if (chemins.length === 0) return NextResponse.json({ ok: true, rien: true });
  const faits: { path: string; statut: string; message?: string }[] = [];
  for (const path of chemins) {
    if (faits.length > 0 && Date.now() - debut > NOUVELLE_VIDEO_AVANT_MS) break;
    const res = await alleger(path);
    faits.push({ path, ...res });
    // Un autre allègement occupe déjà ce serveur : inutile d'insister à ce passage.
    if (res.statut === "occupe") break;
  }
  return NextResponse.json({ ok: true, faits });
}
