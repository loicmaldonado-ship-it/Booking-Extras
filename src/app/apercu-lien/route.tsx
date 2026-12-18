import { ImageResponse } from "next/og";
import { NextResponse, type NextRequest } from "next/server";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { LogoMark } from "@/components/ui/logo";
import { nettoyerTexteCarte, signatureCarteValide } from "@/lib/apercu-carte";

export const runtime = "nodejs";

// Image d'aperçu d'un lien partagé (voir src/lib/apercu-carte.ts) : 1200 × 630, le format attendu par Mail,
// Messages et WhatsApp. Ligne du haut = ce que c'est (« Casting », « Documents de tournage »…), en grand = le projet.
const polices = new Map<string, Promise<Buffer>>();
function lirePolice(fichier: string) {
  if (!polices.has(fichier)) polices.set(fichier, readFile(join(process.cwd(), "src/app/fonts", fichier)));
  return polices.get(fichier)!;
}

// Taille du grand titre selon sa longueur : un nom court s'affiche en très grand, un long titre d'annonce reste
// sur trois lignes au plus.
function tailleTitre(texte: string): number {
  if (texte.length <= 12) return 150;
  if (texte.length <= 24) return 110;
  if (texte.length <= 48) return 80;
  return 60;
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const quoi = nettoyerTexteCarte(params.get("q"));
  const projet = nettoyerTexteCarte(params.get("p"));
  if (!quoi || !signatureCarteValide(quoi, projet, params.get("s"))) {
    return NextResponse.json({ error: "Aperçu introuvable." }, { status: 404 });
  }

  // Sans projet (annonce introuvable…), le texte unique passe en grand.
  const eyebrow = projet ? quoi : null;
  const titre = projet || quoi;
  const [police500, police700] = await Promise.all([lirePolice("SpaceGrotesk-500.ttf"), lirePolice("SpaceGrotesk-700.ttf")]);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px 84px",
          backgroundColor: "#d9cdef",
          backgroundImage:
            "radial-gradient(ellipse 420px 300px at 0% 100%, #c6b3e8 99%, transparent 100%), radial-gradient(ellipse 330px 300px at 100% 20%, #bccbb3 99%, transparent 100%)",
          color: "#1d1a2b",
          fontFamily: "Space Grotesk",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <LogoMark size={64} />
          <div style={{ display: "flex", fontSize: 30, fontWeight: 700, letterSpacing: 4 }}>BOOKING EXTRAS</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {eyebrow && (
            <div style={{ display: "flex", fontSize: 44, fontWeight: 500, color: "#4a4360" }}>{eyebrow}</div>
          )}
          <div
            style={{
              display: "flex",
              fontSize: tailleTitre(titre),
              fontWeight: 700,
              lineHeight: 1.02,
              letterSpacing: -2,
            }}
          >
            {titre}
          </div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: [
        { name: "Space Grotesk", data: police500, weight: 500, style: "normal" },
        { name: "Space Grotesk", data: police700, weight: 700, style: "normal" },
      ],
      // Le texte est figé par la signature : l'image ne change jamais pour une même adresse.
      headers: { "Cache-Control": "public, max-age=86400, s-maxage=604800" },
    }
  );
}
