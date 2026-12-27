"use server";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentProfile } from "@/lib/auth/session";
import { hasSectionAccess } from "@/lib/auth/sections";
import { isOwner } from "@/lib/auth/owner";
import { PAGE_DRIEETS, liensCalendrier, type Commission } from "./commissions";

type MinorResult = { error?: string; success?: string };
// ——— Calendrier des commissions : réservé aux comptes propriétaires (la liste est commune à toutes les équipes) ———
const proprietaire = async () => { const p = await getCurrentProfile(); return !!p && hasSectionAccess(p, "/mineurs") && isOwner(p); };
const jour = (v: unknown) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;

// Va lire la page de la DRIEETS et dit si le calendrier qu'elle propose est celui déjà pris en compte.
export async function chercherCalendrierCommissions(): Promise<{ error?: string; url?: string; nouveau?: boolean }> {
  if (!await proprietaire()) return { error: "Non autorisé." };
  let html: string;
  try {
    const res = await fetch(PAGE_DRIEETS, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(25000) });
    if (!res.ok) return { error: "Le site de la DRIEETS ne répond pas. Réessaie plus tard." };
    html = (await res.text()).slice(0, 2_000_000);
  } catch { return { error: "Le site de la DRIEETS ne répond pas. Réessaie plus tard." }; }
  const url = liensCalendrier(html, PAGE_DRIEETS)[0];
  if (!url) return { error: "Aucun calendrier trouvé sur la page de la DRIEETS : ouvre la page pour vérifier." };
  const { data } = await createAdminClient().from("minor_commission_calendar").select("url").maybeSingle();
  return { url, nouveau: data?.url !== url };
}

export async function saveCommissionDates(annee: number, lignes: Commission[], url: string | null): Promise<MinorResult> {
  if (!await proprietaire()) return { error: "Non autorisé." };
  if (!Number.isInteger(annee) || annee < 2026 || annee > 2100 || !Array.isArray(lignes) || lignes.length > 80) return { error: "Calendrier invalide." };
  const propres: Commission[] = [];
  for (const l of lignes) {
    if (!l || (l.zone !== "idf" && l.zone !== "92") || !jour(l.reunion) || !jour(l.butoir)) return { error: "Chaque ligne doit avoir sa date de réunion et sa date de dépôt." };
    if (Number(l.reunion.slice(0, 4)) !== annee) return { error: `Toutes les réunions doivent être en ${annee}.` };
    if (l.butoir >= l.reunion) return { error: "La date de dépôt doit être avant la réunion." };
    if (propres.some(p => p.zone === l.zone && p.reunion === l.reunion)) return { error: "Une réunion est en double dans la même colonne." };
    propres.push({ zone: l.zone, reunion: l.reunion, butoir: l.butoir });
  }
  const adresse = url && url.startsWith(new URL(PAGE_DRIEETS).origin + "/") && url.length < 600 ? url : null;
  const { error } = await createAdminClient().rpc("save_minor_commission_dates", { p_year: annee, p_rows: propres, p_url: adresse });
  if (error) return { error: "Dates non enregistrées." };
  revalidatePath("/projets/[id]/mineurs", "page"); return { success: `Calendrier ${annee} enregistré.` };
}

