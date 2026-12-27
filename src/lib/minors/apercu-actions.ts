"use server";
import { createAdminClient } from "@/lib/supabase/admin";
import { MINOR_BUCKET, staffDossier, tokenHash } from "./dossiers";

type Apercu = { url?: string; mime?: string; nom?: string; error?: string };
const UUID = /^[0-9a-f-]{36}$/i;

// Adresse signée d'une minute, demandée au clic et SANS téléchargement forcé, pour afficher la pièce dans une fenêtre.
async function signer(doc: { storage_path: string | null; mime_type: string | null; filename: string | null } | null): Promise<Apercu> {
  if (!doc?.storage_path) return { error: "Pièce introuvable." };
  const { data, error } = await createAdminClient().storage.from(MINOR_BUCKET).createSignedUrl(doc.storage_path, 60);
  if (error || !data) return { error: "Aperçu indisponible. Réessaie." };
  return { url: data.signedUrl, mime: doc.mime_type ?? "", nom: doc.filename ?? "Pièce" };
}

// Équipe casting : mêmes droits que l'ouverture du dossier.
export async function apercuPieceEquipe(dossierId: string, documentId: string): Promise<Apercu> {
  if (!UUID.test(dossierId) || !UUID.test(documentId) || !await staffDossier(dossierId)) return { error: "Non autorisé." };
  const { data } = await createAdminClient().from("minor_documents").select("storage_path,mime_type,filename").eq("id", documentId).eq("dossier_id", dossierId).maybeSingle();
  return signer(data);
}

// Production : par le lien du projet, pour une pièce d'un dossier de CE projet (jamais une pièce refusée).
export async function apercuPieceProduction(token: string, dossierId: string, cle: string): Promise<Apercu> {
  if (!/^[0-9a-f]{64}$/.test(token) || !UUID.test(dossierId) || !/^(guardian_1|extra_[0-9a-f-]{36})$/.test(cle)) return { error: "Lien invalide." };
  const admin = createAdminClient();
  const { data: lien } = await admin.from("minor_project_links").select("projet_id").eq("token_hash", tokenHash(token)).is("revoked_at", null).gt("expires_at", new Date().toISOString()).maybeSingle();
  if (!lien) return { error: "Lien invalide, coupé ou expiré." };
  const { data: dossier } = await admin.from("minor_dossiers").select("id").eq("id", dossierId).eq("projet_id", lien.projet_id).maybeSingle();
  if (!dossier) return { error: "Dossier introuvable." };
  const { data } = await admin.from("minor_documents").select("storage_path,mime_type,filename,state").eq("dossier_id", dossierId).eq("source_key", cle).maybeSingle();
  if (data?.state === "refused") return { error: "Pièce refusée : elle n’est plus consultable." };
  return signer(data);
}
