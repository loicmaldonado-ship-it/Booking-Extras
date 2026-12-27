"use server";
import { randomBytes, randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentProfile, checkProjetAccess } from "@/lib/auth/session";
import { hasSectionAccess } from "@/lib/auth/sections";
import { getSiteOrigin } from "@/lib/partage/data";
import { validateImageUpload, validatePdfUpload } from "@/lib/media/validate-upload";
import { tokenHash, MINOR_BUCKET } from "./dossiers";

type Resultat = { error?: string; success?: string; url?: string };
const JOUR = 24 * 60 * 60 * 1000;
const jourLong = (d: Date) => new Intl.DateTimeFormat("fr-FR", { dateStyle: "full", timeZone: "Europe/Paris" }).format(d);

async function equipe(project: string) {
  const profil = await getCurrentProfile();
  if (!/^[0-9a-f-]{36}$/i.test(project) || !profil || !hasSectionAccess(profil, "/mineurs") || await checkProjetAccess(project)) return null;
  return profil;
}
const lienVivant = (project: string) => createAdminClient().from("minor_project_links").select("id,created_at,expires_at").eq("projet_id", project).is("revoked_at", null).order("created_at", { ascending: false }).limit(1).maybeSingle();

// Un seul lien production vivant par projet : en créer un coupe le précédent. L'adresse n'est montrée qu'une fois.
export async function creerLienProduction(project: string): Promise<Resultat> {
  const profil = await equipe(project); if (!profil) return { error: "Non autorisé." };
  const admin = createAdminClient();
  const { error: coupe } = await admin.from("minor_project_links").update({ revoked_at: new Date().toISOString() }).eq("projet_id", project).is("revoked_at", null);
  if (coupe) return { error: "Lien non créé." };
  const token = randomBytes(32).toString("hex");
  const { error } = await admin.from("minor_project_links").insert({ projet_id: project, token_hash: tokenHash(token), created_by: profil.id });
  if (error) return { error: "Lien non créé." };
  revalidatePath(`/projets/${project}/mineurs`);
  return { success: "Lien créé pour 7 jours. Copie-le maintenant : il ne sera plus affiché.", url: `${await getSiteOrigin()}/mineurs/production/${token}` };
}
export async function allongerLienProduction(project: string): Promise<Resultat> {
  if (!await equipe(project)) return { error: "Non autorisé." };
  const { data: lien } = await lienVivant(project);
  if (!lien) return { error: "Aucun lien production en cours." };
  const nouvelle = Math.min(Math.max(Date.parse(lien.expires_at), Date.now()) + 7 * JOUR, Date.parse(lien.created_at) + 60 * JOUR);
  if (nouvelle <= Date.parse(lien.expires_at)) return { error: "Ce lien a atteint sa durée maximale (60 jours) : crée-en un nouveau." };
  const { error } = await createAdminClient().from("minor_project_links").update({ expires_at: new Date(nouvelle).toISOString() }).eq("id", lien.id);
  if (error) return { error: "Lien non allongé." };
  revalidatePath(`/projets/${project}/mineurs`);
  return { success: `Lien valable jusqu’au ${jourLong(new Date(nouvelle))}. La production garde le même lien.` };
}
export async function couperLienProduction(project: string): Promise<Resultat> {
  if (!await equipe(project)) return { error: "Non autorisé." };
  const { error } = await createAdminClient().from("minor_project_links").update({ revoked_at: new Date().toISOString() }).eq("projet_id", project).is("revoked_at", null);
  if (error) return { error: "Lien non coupé." };
  revalidatePath(`/projets/${project}/mineurs`);
  return { success: "Lien production coupé." };
}

// Dépôt d'une pièce par la production, depuis son lien (sans compte).
export async function deposerPieceProduction(token: string, dossierId: string, cle: string, fd: FormData): Promise<Resultat> {
  if (!/^[0-9a-f]{64}$/.test(token) || !/^[0-9a-f-]{36}$/i.test(dossierId) || !/^(guardian_1|extra_[0-9a-f-]{36})$/.test(cle)) return { error: "Lien invalide." };
  const admin = createAdminClient();
  const { data: lien } = await admin.from("minor_project_links").select("id,projet_id,expires_at,revoked_at,upload_count").eq("token_hash", tokenHash(token)).maybeSingle();
  if (!lien || lien.revoked_at || Date.parse(lien.expires_at) <= Date.now()) return { error: "Lien invalide, coupé ou expiré." };
  if (lien.upload_count >= 200) return { error: "Limite de dépôts atteinte : demandez un nouveau lien à l’équipe casting." };
  const { data: dossier } = await admin.from("minor_dossiers").select("id").eq("id", dossierId).eq("projet_id", lien.projet_id).maybeSingle();
  if (!dossier) return { error: "Dossier introuvable." };
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0 || file.size > 10 * 1024 * 1024) return { error: "Choisissez un PDF ou une photo de 10 Mo maximum." };
  const validation = file.type === "application/pdf" ? await validatePdfUpload(file, 10 * 1024 * 1024) : await validateImageUpload(file, 10 * 1024 * 1024);
  if (validation.error) return { error: validation.error };
  const ext = file.type === "application/pdf" ? "pdf" : file.type === "image/jpeg" ? "jpg" : file.type === "image/png" ? "png" : "webp";
  const path = `${dossierId}/${randomUUID()}.${ext}`;
  const { error: depot } = await admin.storage.from(MINOR_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
  if (depot) return { error: "Le fichier n’a pas pu être déposé. Réessayez." };
  const { data: ancien, error } = await admin.rpc("commit_minor_project_upload", { p_hash: tokenHash(token), p_dossier: dossierId, p_key: cle, p_path: path, p_filename: file.name.replace(/[^\p{L}\p{N} ._-]/gu, "_").slice(0, 200), p_mime: file.type });
  if (error) { await admin.storage.from(MINOR_BUCKET).remove([path]); return { error: "Dépôt refusé : le lien a changé ou cette pièce n’est pas attendue." }; }
  if (ancien) await admin.storage.from(MINOR_BUCKET).remove([ancien]);
  revalidatePath(`/mineurs/production/${token}`); revalidatePath(`/projets/${lien.projet_id}/mineurs`);
  return { success: "Document bien reçu. L’équipe casting va le vérifier." };
}
