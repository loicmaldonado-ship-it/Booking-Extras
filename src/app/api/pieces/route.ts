import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentProfile } from "@/lib/auth/session";
import { validateImageUpload, validatePdfUpload } from "@/lib/media/validate-upload";
import { BUCKET_PIECES, verifierCible } from "@/lib/pieces/data";
import { PIECES_MAX, PIECE_PDF_MAX_OCTETS, type PieceJointe } from "@/lib/pieces/types";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EXTENSION = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;

// Ajout d'un fichier à un modèle de message (`modele`) ou à la convocation d'une journée (`journee`).
// Route dédiée plutôt qu'une action serveur : un envoi multipart d'action peut échouer (« Unexpected end of form »).
export async function POST(request: Request) {
  try {
    const hote = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? new URL(request.url).host;
    const origin = request.headers.get("origin");
    if (!origin || new URL(origin).host !== hote) return Response.json({ error: "Origine non autorisée." }, { status: 403 });
  } catch {
    return Response.json({ error: "Origine non autorisée." }, { status: 403 });
  }
  if (Number(request.headers.get("content-length") ?? 0) > 21 * 1024 * 1024) {
    return Response.json({ error: "Fichier trop volumineux (15 Mo maximum)." }, { status: 413 });
  }
  const profile = await getCurrentProfile();
  if (!profile) return Response.json({ error: "Non autorisé." }, { status: 401 });

  let body: FormData;
  try {
    body = await request.formData();
  } catch {
    return Response.json({ error: "Le fichier n'a pas pu être reçu. Réessaie." }, { status: 400 });
  }
  const fichier = body.get("fichier");
  const modele = String(body.get("modele") ?? "");
  const journee = String(body.get("journee") ?? "");
  if (!(fichier instanceof File)) return Response.json({ error: "Choisis un fichier." }, { status: 400 });
  if (!!modele === !!journee || (modele && !UUID.test(modele)) || (journee && !UUID.test(journee))) {
    return Response.json({ error: "Cible invalide." }, { status: 400 });
  }
  const droit = await verifierCible({ templateId: modele || null, journeeId: journee || null });
  if (droit.error) return Response.json({ error: droit.error }, { status: 404 });

  const admin = createAdminClient();
  const colonne = modele ? "template_id" : "journee_id";
  const cibleId = modele || journee;
  const { count } = await admin.from("pieces_jointes").select("id", { count: "exact", head: true }).eq(colonne, cibleId).gt("expire_le", new Date().toISOString());
  if ((count ?? 0) >= PIECES_MAX) return Response.json({ error: `${PIECES_MAX} fichiers maximum ici.` }, { status: 400 });

  let mime: keyof typeof EXTENSION;
  if (fichier.type === "application/pdf") {
    const v = await validatePdfUpload(fichier, PIECE_PDF_MAX_OCTETS);
    if (v.error) return Response.json({ error: v.error }, { status: 400 });
    mime = "application/pdf";
  } else {
    const v = await validateImageUpload(fichier);
    if (v.error || !v.mimeType) return Response.json({ error: v.error ?? "Fichier non pris en charge (PDF, JPEG, PNG ou WebP)." }, { status: 400 });
    mime = v.mimeType;
  }

  const chemin = `${cibleId}/${crypto.randomUUID()}.${EXTENSION[mime]}`;
  const { error: uploadError } = await admin.storage.from(BUCKET_PIECES).upload(chemin, fichier, { contentType: mime, upsert: false });
  if (uploadError) return Response.json({ error: "Impossible d'enregistrer le fichier." }, { status: 500 });

  const nom = fichier.name.replace(/[\\/]/g, "_").trim().slice(0, 200) || `fichier.${EXTENSION[mime]}`;
  const { data: ligne, error: insertError } = await admin
    .from("pieces_jointes")
    .insert({ [colonne]: cibleId, nom, chemin, mime, taille: fichier.size, created_by: profile.id })
    .select("id, nom, mime, taille, token, expire_le")
    .single<PieceJointe>();
  if (insertError || !ligne) {
    await admin.storage.from(BUCKET_PIECES).remove([chemin]);
    return Response.json({ error: "Le fichier n'a pas pu être ajouté." }, { status: 500 });
  }
  return Response.json({ piece: ligne });
}
