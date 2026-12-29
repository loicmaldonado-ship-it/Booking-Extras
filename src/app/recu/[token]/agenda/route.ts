import { NextResponse, type NextRequest } from "next/server";
import { journeePourAgenda } from "@/lib/bookings/agenda";
import { ficheAgenda } from "@/lib/bookings/agenda-regles";

export const dynamic = "force-dynamic";

// « 📅 Ajouter à mon agenda » (29/12/2026) : la journée de tournage du message suivi, en fiche d'agenda (.ics) que le
// téléphone propose d'ajouter au calendrier. Lien personnel, sans compte, comme la page « Bien reçu ».
export async function GET(_request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const journee = await journeePourAgenda(token);
  const fiche = journee ? ficheAgenda({ ...journee, maintenant: new Date() }) : null;
  if (!journee || !fiche) return new NextResponse("Aucune journée à ajouter pour ce lien.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  return new NextResponse(fiche, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="tournage-${journee.date}.ics"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
