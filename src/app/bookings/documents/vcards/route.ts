import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkProjetAccess } from "@/lib/auth/session";
import { sanitizeFilenamePart } from "@/lib/export/xlsx";
import { assemblerVcf, construireVcard } from "@/lib/export/vcard";

type Row = {
  heure_convocation: string | null;
  fonction: string | null;
  cachet: string | null;
  figurants: { prenom: string; nom: string; telephone: string | null; email: string | null } | null;
};

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const projetId = sp.get("projet_id");
  const date = sp.get("date");
  if (!projetId || !date) return NextResponse.json({ error: "projet_id et date requis." }, { status: 400 });

  const accessError = await checkProjetAccess(projetId);
  if (accessError) return NextResponse.json({ error: accessError }, { status: 403 });

  // Par défaut : tout le monde booké ce jour-là. `confirmes=1` : seulement les confirmé·es du jour.
  const seulementConfirmes = sp.get("confirmes") === "1";

  const supabase = createAdminClient();
  // "Présent sur la journée" = tout le monde booké ce jour-là, sauf celles et ceux qui ne viendront pas
  // (indisponible/annulé) — pas seulement les bookings déjà passés au statut "confirmé", sans quoi l'export
  // ressort vide tant que le suivi n'est pas terminé. L'option « confirmé·es » restreint à ce statut.
  let requeteBookings = supabase
    .from("bookings")
    .select("heure_convocation, fonction, cachet, figurants!bookings_figurant_id_fkey(prenom, nom, telephone, email)")
    .eq("projet_id", projetId)
    .eq("date", date);
  requeteBookings = seulementConfirmes
    ? requeteBookings.eq("statut", "confirmé")
    : requeteBookings.neq("statut", "indisponible").neq("statut", "annulé");
  const [{ data: projet }, { data: bookingsRaw }] = await Promise.all([
    supabase.from("projets").select("nom").eq("id", projetId).single(),
    requeteBookings.order("heure_convocation").returns<Row[]>(),
  ]);
  const projetNom = projet?.nom ?? "";

  const cards = (bookingsRaw ?? []).flatMap((b) => {
    if (!b.figurants) return [];
    const f = b.figurants;
    const noteParts = [b.fonction, b.cachet, b.heure_convocation ? `Convocation ${b.heure_convocation.slice(0, 5)}` : null].filter(
      (v): v is string => !!v
    );
    const carte = construireVcard({
      prenom: f.prenom,
      nom: f.nom,
      telephone: f.telephone,
      email: f.email,
      organisation: projetNom || null,
      note: noteParts.length > 0 ? noteParts.join(" — ") : null,
    });
    return carte ? [carte] : [];
  });

  const body = assemblerVcf(cards);

  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/vcard; charset=utf-8",
      "Content-Disposition": `attachment; filename="${sanitizeFilenamePart(projetNom)}-${date}${seulementConfirmes ? "-confirmes" : ""}.vcf"`,
    },
  });
}
