import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { BookingForm } from "@/components/bookings/booking-form";
import { BackLink } from "@/components/ui/back-link";
import { updateBooking } from "@/lib/bookings/actions";
import type { Booking } from "@/lib/bookings/types";
import { baremePourEquipes, clesEquipeProjets } from "@/lib/bareme/equipe";
import { getCurrentProfile, getAccessibleProjetIds, idsOrNone, requireProjetAccess } from "@/lib/auth/session";
import { comedienPoolClause } from "@/lib/figurants/comedien-privacy";
import { completerChoix } from "@/lib/figurants/choix";
import { fetchAll } from "@/lib/supabase/fetch-all";

export default async function ModifierBookingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = createAdminClient();
  const profile = await getCurrentProfile();
  const accessibleIds = profile ? await getAccessibleProjetIds(profile) : null;

  let projetsQuery = supabase.from("projets").select("id, nom, convention").order("nom");
  if (accessibleIds !== null) projetsQuery = projetsQuery.in("id", idsOrNone(accessibleIds));

  // Liste soumise à la RLS (SEC-04/CAN-02) : profils sans compte et comédien·nes de la base privée des autres équipes exclus.
  // Une requête neuve par paquet : .range() sur une requête partagée faisait lire la même plage à tous les paquets.
  const clientRls = await createServerSupabaseClient();
  const comedienClause = comedienPoolClause(profile);
  const figurantsQuery = () => {
    const q = clientRls.from("figurants").select("id, prenom, nom").order("nom").order("prenom").order("id");
    return comedienClause ? q.or(comedienClause) : q;
  };

  const [{ data: booking }, { data: figurantsRls }, { data: projets }] =
    await Promise.all([
      supabase.from("bookings").select("*").eq("id", id).single<Booking>(),
      fetchAll((a, b) => figurantsQuery().range(a, b)),
      projetsQuery,
    ]);
  const figurants = await completerChoix(figurantsRls, profile, (c) => ({ id: c.id, prenom: c.prenom, nom: c.nom }));

  if (!booking) notFound();
  await requireProjetAccess(booking.projet_id);

  // Barème de l'équipe de chaque projet proposé (barème par équipe).
  const clesEquipe = await clesEquipeProjets(supabase, (projets ?? []).map((p) => p.id));
  const { cachets: bareme } = await baremePourEquipes(supabase, [...clesEquipe.values()]);
  const projetsAvecEquipe = (projets ?? []).map((p) => ({ ...p, equipe_cle: clesEquipe.get(p.id) ?? null }));

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <BackLink href={`/bookings/${id}`} label="Retour au booking" />

      <div>
        <h1 className="text-3xl font-semibold">Modifier le booking</h1>
      </div>
      <BookingForm
        action={updateBooking.bind(null, id)}
        booking={booking}
        figurants={figurants ?? []}
        projets={projetsAvecEquipe}
        bareme={bareme}
      />
    </div>
  );
}
