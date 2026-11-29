import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { PIECES_EMAIL_MAX_OCTETS, tailleLisible } from "@/lib/pieces/types";
import { nomsPiecesUniques } from "./pdf-roles";

export const BUCKET_PDF_ROLES = "casting-role-documents";

export type PdfRoleOuvert = { roleId: string; nom: string; fichier: string; chemin: string };

// Rôles ouverts aux agents qui ont un PDF dans leur calibrage : ce sont eux qui partent avec le mail des agents
// (les mêmes rôles que ceux que l'agent voit sur son lien).
export async function pdfDesRolesOuverts(projetId: string): Promise<PdfRoleOuvert[]> {
  const { data } = await createAdminClient()
    .from("casting_roles")
    .select("id, nom, pdf_storage_path, pdf_filename")
    .eq("projet_id", projetId)
    .eq("ouvert_agents", true)
    .not("pdf_storage_path", "is", null)
    .order("ordre")
    .order("created_at")
    .returns<{ id: string; nom: string; pdf_storage_path: string; pdf_filename: string | null }[]>();
  return (data ?? []).map((r) => ({ roleId: r.id, nom: r.nom, fichier: r.pdf_filename ?? `${r.nom}.pdf`, chemin: r.pdf_storage_path }));
}

// Télécharge les PDF pour les joindre à un mail. Au-delà de ~18 Mo au total, Gmail refuserait le mail : on s'arrête
// avant d'envoyer quoi que ce soit, avec de quoi corriger (retirer des rôles, ou décocher les pièces jointes).
export async function chargerPdfPourMail(
  pdfs: PdfRoleOuvert[]
): Promise<{ attachments?: { filename: string; content: Buffer }[]; error?: string }> {
  if (pdfs.length === 0) return { attachments: [] };
  const admin = createAdminClient();
  const noms = nomsPiecesUniques(pdfs.map((p) => p.fichier));
  const attachments: { filename: string; content: Buffer }[] = [];
  let total = 0;
  for (let i = 0; i < pdfs.length; i++) {
    const { data, error } = await admin.storage.from(BUCKET_PDF_ROLES).download(pdfs[i].chemin);
    if (error || !data) return { error: `Le PDF du rôle « ${pdfs[i].nom} » est introuvable : renvoie-le depuis « Calibrer ».` };
    const contenu = Buffer.from(await data.arrayBuffer());
    total += contenu.length;
    attachments.push({ filename: noms[i], content: contenu });
  }
  if (total > PIECES_EMAIL_MAX_OCTETS) {
    return {
      error: `Les PDF des rôles ouverts pèsent ${tailleLisible(total)} : trop lourd pour un mail (${tailleLisible(PIECES_EMAIL_MAX_OCTETS)} maximum). Décoche « Joindre les PDF » ou ferme des rôles aux agents.`,
    };
  }
  return { attachments };
}
