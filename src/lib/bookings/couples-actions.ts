"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkProjetAccess, getCurrentProfile } from "@/lib/auth/session";
import { partenairesDuProjet } from "@/lib/casting/partenaires";
import { couplesManuelsDuProjet } from "@/lib/bookings/couples";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function rafraichir() {
  revalidatePath("/bookings");
  revalidatePath("/bookings/documents");
}

// « 👫 Mettre en couple » (30/12/2026) : l'équipe relie elle-même deux personnes d'un projet. Les deux doivent déjà
// avoir un booking sur le projet, et aucune ne doit être en couple (candidature à deux ou couple déjà posé).
export async function mettreEnCouple(projetId: string, figurantAId: string, figurantBId: string): Promise<{ error?: string }> {
  if (![projetId, figurantAId, figurantBId].every((v) => typeof v === "string" && UUID.test(v)) || figurantAId === figurantBId) {
    return { error: "Coche exactement deux personnes." };
  }
  const accessError = await checkProjetAccess(projetId);
  if (accessError) return { error: accessError };

  const supabase = createAdminClient();
  const [{ data: bookes, error: bookesError }, couples, manuels] = await Promise.all([
    supabase.from("bookings").select("figurant_id").eq("projet_id", projetId).in("figurant_id", [figurantAId, figurantBId]).limit(1000),
    partenairesDuProjet(projetId),
    couplesManuelsDuProjet(projetId),
  ]);
  if (bookesError) return { error: "Impossible de vérifier les bookings. Réessaie." };
  const presents = new Set((bookes ?? []).map((b) => b.figurant_id));
  if (!presents.has(figurantAId) || !presents.has(figurantBId)) return { error: "Ces deux personnes doivent être dans les bookings du projet." };
  if ([figurantAId, figurantBId].some((id) => couples.parFigurant.has(id) || manuels.has(id))) {
    return { error: "L'une de ces personnes est déjà en couple sur ce projet." };
  }

  const { error } = await supabase.from("projet_couples").insert({
    projet_id: projetId,
    figurant_a_id: figurantAId,
    figurant_b_id: figurantBId,
    cree_par: (await getCurrentProfile())?.id ?? null,
  });
  if (error) return { error: error.code === "23505" ? "L'une de ces personnes est déjà en couple sur ce projet." : "Le couple n'a pas pu être enregistré. Réessaie." };
  rafraichir();
  return {};
}

// « ✂️ Séparer le couple » : seulement un couple posé par l'équipe. Un couple venu d'une candidature à deux reste
// attaché à sa candidature.
export async function separerCouple(projetId: string, figurantId: string): Promise<{ error?: string }> {
  if (![projetId, figurantId].every((v) => typeof v === "string" && UUID.test(v))) return { error: "Couple introuvable." };
  const accessError = await checkProjetAccess(projetId);
  if (accessError) return { error: accessError };
  const { data, error } = await createAdminClient()
    .from("projet_couples")
    .delete()
    .eq("projet_id", projetId)
    .or(`figurant_a_id.eq.${figurantId},figurant_b_id.eq.${figurantId}`)
    .select("id");
  if (error) return { error: "Le couple n'a pas pu être séparé. Réessaie." };
  if ((data ?? []).length === 0) return { error: "Ce couple vient d'une candidature à deux : il ne se sépare pas ici." };
  rafraichir();
  return {};
}

// « ＋ L'ajouter à cette journée » : le ou la partenaire qui manque rejoint la journée, avec la même fonction, le même
// cachet et le même horaire que la personne déjà bookée. Aucun message n'est envoyé.
export async function ajouterPartenaireALaJournee(bookingId: string): Promise<{ error?: string }> {
  if (typeof bookingId !== "string" || !UUID.test(bookingId)) return { error: "Booking introuvable." };
  const supabase = createAdminClient();
  const { data: booking, error: lectureError } = await supabase
    .from("bookings")
    .select("id, projet_id, date, figurant_id, fonction, cachet, heure_convocation")
    .eq("id", bookingId)
    .maybeSingle();
  if (lectureError || !booking) return { error: "Booking introuvable." };
  const accessError = await checkProjetAccess(booking.projet_id);
  if (accessError) return { error: accessError };

  const [couples, manuels] = await Promise.all([partenairesDuProjet(booking.projet_id), couplesManuelsDuProjet(booking.projet_id)]);
  const partenaire = couples.parFigurant.get(booking.figurant_id) ?? manuels.get(booking.figurant_id);
  if (!partenaire) return { error: "Cette personne n'est pas en couple sur ce projet." };

  const { data: deja, error: dejaError } = await supabase
    .from("bookings")
    .select("id")
    .eq("projet_id", booking.projet_id)
    .eq("date", booking.date)
    .eq("figurant_id", partenaire.id)
    .maybeSingle();
  if (dejaError) return { error: "Impossible de vérifier la journée. Réessaie." };
  if (deja) return { error: `${partenaire.nom} est déjà dans cette journée.` };

  const { error } = await supabase.from("bookings").insert({
    figurant_id: partenaire.id,
    projet_id: booking.projet_id,
    date: booking.date,
    candidature_id: null,
    fonction: booking.fonction,
    cachet: booking.cachet,
    heure_convocation: booking.heure_convocation,
  });
  if (error) return { error: `${partenaire.nom} n'a pas pu être ajouté·e à la journée. Réessaie.` };
  // Comme tout envoi dans une journée : la fiche devient visible dans la Base Profils.
  const { error: ficheError } = await supabase.from("figurants").update({ confirme: true }).eq("id", partenaire.id);
  rafraichir();
  revalidatePath("/bookings/planning");
  if (ficheError) return { error: `${partenaire.nom} est dans la journée, mais sa fiche n'a pas pu être mise à jour.` };
  return {};
}
