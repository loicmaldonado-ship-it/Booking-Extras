import type { Metadata } from "next";
import { headers } from "next/headers";
import { apercuProjet } from "@/lib/apercu-lien";
import Link from "@/components/ui/lien";
import { createAdminClient } from "@/lib/supabase/admin";
import { Card } from "@/components/ui/card";
import { Logo } from "@/components/ui/logo";
import { projetNomPublic } from "@/lib/projets/types";
import { formatPrenom } from "@/lib/noms";
import { BienRecuBouton } from "@/components/messages/bien-recu-bouton";
import { journeePourAgenda } from "@/lib/bookings/agenda";
import { AnchorButton } from "@/components/ui/button";
import { lienItineraire } from "@/lib/itineraire";

export const dynamic = "force-dynamic";


// Aperçu du lien : le message et son projet. Ne coche rien (le « Bien reçu » se fait d'un clic sur la page).
export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const { data: ligne } = /^[0-9a-f-]{36}$/i.test(token)
    ? await createAdminClient()
        .from("envoi_destinataires")
        .select("envois(titre, projet_id)")
        .eq("token", token)
        .maybeSingle<{ envois: { titre: string; projet_id: string | null } | null }>()
    : { data: null };
  return apercuProjet(ligne?.envois?.projet_id, { quoi: ligne?.envois?.titre ?? "Message", robots: { index: false, follow: false } });
}

// Lien « 👍 Bien reçu » ajouté aux messages d'info (onglet Messages d'une
// journée) : la personne confirme la réception en un clic, sans compte.
// Un bouton plutôt qu'une confirmation à l'ouverture : les antivirus de
// messagerie ouvrent les liens tout seuls, ça fausserait le suivi.
export default async function BienRecuPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { data: ligne } = /^[0-9a-f-]{36}$/i.test(token)
    ? await createAdminClient()
        .from("envoi_destinataires")
        .select("accuse_le, figurants(prenom), envois(titre, projets(nom, confidentiel, nom_code))")
        .eq("token", token)
        .maybeSingle<{
          accuse_le: string | null;
          figurants: { prenom: string } | null;
          envois: { titre: string; projets: { nom: string; confidentiel: boolean; nom_code: string | null } | null } | null;
        }>()
    : { data: null };
  // Journée de tournage liée à ce message (s'il y en a une, encore à venir) : proposée pour l'agenda du téléphone.
  const journee = ligne ? await journeePourAgenda(token) : null;
  const jour = journee
    ? new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${journee.date}T00:00:00Z`))
    : "";
  const jourEcrit = jour.charAt(0).toLocaleUpperCase("fr-FR") + jour.slice(1);

  return (
    <div className="mx-auto flex max-w-md flex-col gap-6 px-4 py-10">
      <Link href="/" aria-label="Accueil">
        <Logo iconSize={44} />
      </Link>
      <Card className="flex flex-col gap-4">
        {!ligne ? (
          <>
            <h1 className="text-lg font-semibold">Lien invalide</h1>
            <p className="text-sm text-text-muted">Ce lien n&apos;existe pas ou n&apos;est plus valable.</p>
          </>
        ) : (
          <>
            <h1 className="text-lg font-semibold">
              Bonjour {formatPrenom(ligne.figurants?.prenom)} 👋
            </h1>
            <p className="text-sm text-text-muted">
              Message « {ligne.envois?.titre} » — {projetNomPublic(ligne.envois?.projets, "notre tournage")}
            </p>
            <BienRecuBouton token={token} dejaConfirme={!!ligne.accuse_le} />
            {journee && (
              <div className="flex flex-col gap-2 border-t border-border pt-4">
                <p className="text-sm text-text">
                  <strong className="font-semibold">{jourEcrit}</strong>
                  {journee.heure ? ` — convocation à ${journee.heure.slice(0, 5).replace(":", "h")}` : " — heure à confirmer"}
                  {journee.lieu ? `, ${journee.lieu}` : ""}
                </p>
                {journee.lieu && (
                  <AnchorButton
                    href={lienItineraire(journee.lieu, (await headers()).get("user-agent"))}
                    target="_blank"
                    rel="noopener noreferrer"
                    variant="secondary"
                    className="w-full py-3 text-base"
                  >
                    📍 Itinéraire
                  </AnchorButton>
                )}
                {/* Lien classique (pas un lien Next) : c'est un fichier d'agenda que le téléphone ouvre dans son calendrier. */}
                <AnchorButton href={`/recu/${token}/agenda`} variant="secondary" className="w-full py-3 text-base">
                  📅 Ajouter à mon agenda
                </AnchorButton>
              </div>
            )}
          </>
        )}
      </Card>
    </div>
  );
}
