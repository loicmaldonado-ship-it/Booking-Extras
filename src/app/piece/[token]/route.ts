import { createAdminClient } from "@/lib/supabase/admin";
import { BUCKET_PIECES } from "@/lib/pieces/data";

export const dynamic = "force-dynamic";

// Téléchargement d'une pièce jointe par son lien (envoyé par texto ou affiché dans l'espace de la personne).
// Le bucket est privé : le jeton (non devinable, 64 caractères) est la seule clé d'accès.
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[0-9a-f]{64}$/.test(token)) return new Response("Fichier introuvable.", { status: 404 });
  const admin = createAdminClient();
  const { data: piece } = await admin.from("pieces_jointes").select("nom, chemin, mime, expire_le").eq("token", token).maybeSingle();
  if (!piece) return new Response("Fichier introuvable.", { status: 404 });
  if (new Date(piece.expire_le) < new Date()) return new Response("Ce fichier n'est plus disponible (il est supprimé 3 semaines après l'envoi).", { status: 410 });
  const { data, error } = await admin.storage.from(BUCKET_PIECES).download(piece.chemin);
  if (error || !data) return new Response("Fichier introuvable.", { status: 404 });
  return new Response(new Uint8Array(await data.arrayBuffer()), {
    status: 200,
    headers: {
      "Content-Type": piece.mime,
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(piece.nom)}`,
      "Cache-Control": "private, no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
