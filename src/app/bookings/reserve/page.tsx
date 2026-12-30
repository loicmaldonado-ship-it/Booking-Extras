import { createAdminClient } from "@/lib/supabase/admin";
import { ButtonLink } from "@/components/ui/button";
import { BandeauProjet } from "@/components/projets/bandeau-projet";
import { ReservePanel } from "@/components/bookings/reserve-panel";
import { getReserve } from "@/lib/reserve/data";
import { requireProjetAccess } from "@/lib/auth/session";

export const dynamic = "force-dynamic";
// Titre de l'onglet du navigateur (30/12/2026).
export const metadata = { title: "Bookings · Réserve" };

// La réserve du projet : tous les profils mis de côté, en trombinoscope.
export default async function ReservePage({ searchParams }: { searchParams: Promise<{ projet_id?: string }> }) {
  const { projet_id } = await searchParams;
  if (!projet_id) return <p className="text-text-muted">Choisis un projet.</p>;
  await requireProjetAccess(projet_id);

  const [{ data: projet }, profils] = await Promise.all([
    createAdminClient().from("projets").select("nom").eq("id", projet_id).single(),
    getReserve(projet_id),
  ]);

  return (
    <div className="flex flex-col gap-4">
      <BandeauProjet
        surtitre={
          <>
            <ButtonLink variant="ghost" taille="petit" className="normal-case tracking-normal" href="/bookings">
              ← Bookings
            </ButtonLink>
            🗄️ Réserve
          </>
        }
        nom={projet?.nom ?? ""}
        infos={<span>{profils.length} profil{profils.length > 1 ? "s" : ""} mis de côté. Clique une photo pour l&apos;agrandir.</span>}
      />
      <ReservePanel profils={profils} projet={{ id: projet_id, nom: projet?.nom ?? "" }} />
    </div>
  );
}
