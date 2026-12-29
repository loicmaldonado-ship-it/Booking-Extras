"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkProjetAccess } from "@/lib/auth/session";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

// Pointage le jour J (29/12/2026) : coche ou décoche l'arrivée d'une personne. L'heure est celle du serveur, pour que
// deux téléphones mal réglés donnent la même. Décocher efface l'heure (erreur de case).
export async function pointerArrivee(bookingId: string, arrive: boolean): Promise<{ error?: string; arriveLe?: string | null }> {
  if (!UUID.test(bookingId)) return { error: "Booking introuvable." };
  const supabase = createAdminClient();
  const { data: booking, error: lecture } = await supabase.from("bookings").select("projet_id, arrive_le").eq("id", bookingId).maybeSingle();
  if (lecture || !booking) return { error: "Booking introuvable." };
  const accessError = await checkProjetAccess(booking.projet_id);
  if (accessError) return { error: accessError };
  // Déjà pointé·e par un·e collègue : on garde la première heure.
  const arriveLe = arrive ? (booking.arrive_le ?? new Date().toISOString()) : null;
  const { error } = await supabase.from("bookings").update({ arrive_le: arriveLe }).eq("id", bookingId);
  if (error) return { error: "Le pointage n'a pas pu être enregistré." };
  revalidatePath("/bookings/documents");
  return { arriveLe };
}

// Relevé du pointage d'une journée (plusieurs personnes pointent en même temps, chacune sur son téléphone) : l'heure
// d'arrivée par booking. Lu par /api/releve, jamais comme action serveur.
export async function lirePointage(projetId: string, date: string): Promise<{ error?: string; arrivees: Record<string, string> }> {
  if (!UUID.test(projetId) || !DATE.test(date)) return { error: "Journée introuvable.", arrivees: {} };
  const accessError = await checkProjetAccess(projetId);
  if (accessError) return { error: accessError, arrivees: {} };
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("bookings")
    .select("id, arrive_le")
    .eq("projet_id", projetId)
    .eq("date", date)
    .not("arrive_le", "is", null)
    .order("id")
    .range(0, 999);
  if (error) return { error: "Le pointage n'a pas pu être relu.", arrivees: {} };
  const arrivees: Record<string, string> = {};
  for (const b of data ?? []) if (b.arrive_le) arrivees[b.id] = b.arrive_le;
  return { arrivees };
}
