import type { Metadata } from "next";
import Link from "@/components/ui/lien";
import { apercuProjet } from "@/lib/apercu-lien";
import { createAdminClient } from "@/lib/supabase/admin";
import { Card } from "@/components/ui/card";
import { Logo } from "@/components/ui/logo";
import { projetNomPublic } from "@/lib/projets/types";
import { formatPrenom } from "@/lib/noms";
import { BienRecuBouton } from "@/components/messages/bien-recu-bouton";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Ligne = {
  reponse_recue_le: string | null;
  projet_id: string;
  figurants: { prenom: string } | null;
  projets: { nom: string; confidentiel: boolean; nom_code: string | null } | null;
  casting_presentiel_journees: { date: string } | null;
};

async function lire(token: string): Promise<Ligne | null> {
  if (!UUID.test(token)) return null;
  const { data } = await createAdminClient()
    .from("casting_presentiel_entries")
    .select("reponse_recue_le, projet_id, figurants(prenom), projets(nom, confidentiel, nom_code), casting_presentiel_journees!casting_presentiel_entries_journee_id_fkey(date)")
    .eq("reponse_token", token)
    .maybeSingle<Ligne>();
  return data;
}

// Aperçu du lien : le projet seulement. Ne coche rien (le « Bien reçu » se fait d'un clic sur la page).
export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const ligne = await lire(token);
  return apercuProjet(ligne?.projet_id, { quoi: "Convocation au casting", robots: { index: false, follow: false } });
}

// Lien « 👍 Bien reçu » ajouté à la convocation d'une journée de casting présentiel : la personne (ou son agent)
// confirme d'un clic, sans compte ; la carte de la journée passe en « Répondu ».
export default async function BienRecuPresentielPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const ligne = await lire(token);
  const jour = ligne?.casting_presentiel_journees?.date
    ? new Date(`${ligne.casting_presentiel_journees.date}T12:00:00Z`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })
    : null;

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
            <h1 className="text-lg font-semibold">Bonjour {formatPrenom(ligne.figurants?.prenom)} 👋</h1>
            <p className="text-sm text-text-muted">
              Convocation au casting{jour ? ` du ${jour}` : ""} — {projetNomPublic(ligne.projets, "notre tournage")}
            </p>
            <BienRecuBouton token={token} dejaConfirme={!!ligne.reponse_recue_le} presentiel />
          </>
        )}
      </Card>
    </div>
  );
}
