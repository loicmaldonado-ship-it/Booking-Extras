import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import { Badge } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { BoutonActivite } from "@/components/equipe-fil/bouton-activite";
import { BoutonCorbeille } from "@/components/corbeille/bouton-corbeille";
import { BoutonSondages } from "@/components/sondages/bouton-sondages";
import { BandeauProjet } from "@/components/projets/bandeau-projet";
import { OngletsBookings, ONGLETS_BOOKINGS, type OngletBookings } from "@/components/bookings/onglets-bookings";
import type { PoliceTitre } from "@/components/projets/polices-titre";
import { compterReserve } from "@/lib/reserve/data";
import { getCurrentProfile, type CurrentProfile } from "@/lib/auth/session";
import { hasSectionAccess } from "@/lib/auth/sections";
import { formatDayMonth } from "@/lib/format-date";

export type ProjetEntete = {
  nom: string;
  confidentiel?: boolean | null;
  lieu?: string | null;
  date_debut?: string | null;
  date_fin?: string | null;
};

async function compter(table: "journees" | "essayage_journees" | "liens_validation", projetId: string) {
  let q = createAdminClient().from(table).select("id", { count: "exact", head: true }).eq("projet_id", projetId);
  if (table === "liens_validation") q = q.eq("source", "bookings");
  const { count } = await q;
  return count ?? 0;
}

// Compteurs des onglets. Mémorisés le temps d'un rendu : une page peut les demander dès qu'elle connaît le projet
// (prechargerEnteteProjet), pendant qu'elle lit ses propres données — l'en-tête les trouve alors déjà là, au lieu de
// poser ses quatre questions après tout le reste (vitesse, 12/12/2026).
const compteursOnglets = cache((projetId: string, voitBookings: boolean, voitEssayages: boolean) =>
  Promise.all([
    voitBookings ? compter("journees", projetId) : 0,
    voitEssayages ? compter("essayage_journees", projetId) : 0,
    voitBookings ? compterReserve(projetId) : 0,
    voitBookings ? compter("liens_validation", projetId) : 0,
  ])
);

export function prechargerEnteteProjet(projetId: string, profile: CurrentProfile | null) {
  void compteursOnglets(projetId, hasSectionAccess(profile, "/bookings"), hasSectionAccess(profile, "/essayages"));
}

// Haut des pages Bookings et Essayages : bandeau du projet + onglets (journées, essayages, réserve, liens de
// validation). Les onglets d'une section non autorisée pour un·e assistant·e ne s'affichent pas.
export async function EnteteProjet({
  projetId,
  projet,
  actif,
  police,
}: {
  projetId: string;
  projet: ProjetEntete;
  actif: OngletBookings;
  police?: PoliceTitre;
}) {
  const profile = await getCurrentProfile();
  const voitBookings = hasSectionAccess(profile, "/bookings");
  const voitEssayages = hasSectionAccess(profile, "/essayages");
  const visibles = ONGLETS_BOOKINGS.filter((o) => (o === "essayages" ? voitEssayages : voitBookings));

  const [journees, essayages, reserve, validation] = await compteursOnglets(projetId, voitBookings, voitEssayages);

  const periode =
    projet.date_debut && projet.date_fin
      ? `du ${formatDayMonth(projet.date_debut)} au ${formatDayMonth(projet.date_fin)}`
      : projet.date_debut
        ? `à partir du ${formatDayMonth(projet.date_debut)}`
        : null;

  return (
    <BandeauProjet
      police={police}
      surtitre={
        <>
          {actif === "essayages" ? "👗 Essayages" : "📋 Bookings"}
          {/* À côté du nom de la page, pas parmi les raccourcis de droite (Loïc, 12/12/2026). */}
          <ButtonLink variant="secondary" taille="petit" className="normal-case tracking-normal" href={actif === "essayages" ? "/essayages?switch=1" : "/bookings?switch=1"}>
            Changer de projet
          </ButtonLink>
          {projet.confidentiel && <Badge tone="yellow">Confidentiel</Badge>}
        </>
      }
      nom={projet.nom}
      infos={
        <>
          {projet.lieu && <span>📍 {projet.lieu}</span>}
          {periode && <span>🗓️ {periode}</span>}
        </>
      }
      actions={
        <>
          {voitBookings && (
            <ButtonLink variant="secondary" href={`/bookings/resume?projet_id=${projetId}`}>
              📊 Vue globale
            </ButtonLink>
          )}
          {voitBookings && <BoutonActivite projetId={projetId} section="booking" />}
          {/* Sondage de disponibilités : les demandes du projet et leurs réponses, rangées par date. */}
          {voitBookings && <BoutonSondages projetId={projetId} projetNom={projet.nom} />}
          {hasSectionAccess(profile, "/candidatures") && (
            <ButtonLink variant="secondary" href="/candidatures">
              📄 Candidatures
            </ButtonLink>
          )}
          {hasSectionAccess(profile, "/casting") && (
            <ButtonLink variant="secondary" href="/casting">
              🎬 Casting
            </ButtonLink>
          )}
          {/* Corbeille de 30 jours : journées supprimées, personnes retirées d'une journée, rôles supprimés. */}
          {voitBookings && <BoutonCorbeille projetId={projetId} contenu="Rôles, journées et personnes retirées de ce projet" />}
        </>
      }
      dessous={
        visibles.length > 1 && (
          <OngletsBookings actif={actif} visibles={visibles} compteurs={{ journees, essayages, reserve, validation }} />
        )
      }
    />
  );
}
