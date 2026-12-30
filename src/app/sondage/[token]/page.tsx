import type { Metadata } from "next";
import Link from "@/components/ui/lien";
import { createAdminClient } from "@/lib/supabase/admin";
import { Card } from "@/components/ui/card";
import { Logo } from "@/components/ui/logo";
import { projetNomPublic } from "@/lib/projets/types";
import { formatPrenom } from "@/lib/noms";
import { ReponseSondage } from "@/components/sondages/reponse-sondage";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Tes disponibilités", robots: { index: false, follow: false } };

// Sondage de disponibilités (30/12/2026) : la page que reçoit le profil. Sans compte : le lien personnel suffit.
// Rien n'est enregistré à l'ouverture (les antivirus de messagerie ouvrent les liens tout seuls) : il faut répondre
// puis envoyer.
export default async function SondagePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { data: ligne } = /^[0-9a-f-]{36}$/i.test(token)
    ? await createAdminClient()
        .from("sondage_dispos_destinataires")
        .select("repondu_le, dispos, figurants(prenom), sondages_dispos(dates, message, projets(nom, confidentiel, nom_code))")
        .eq("token", token)
        .maybeSingle<{
          repondu_le: string | null;
          dispos: string[] | null;
          figurants: { prenom: string } | null;
          sondages_dispos: { dates: string[]; message: string | null; projets: { nom: string; confidentiel: boolean; nom_code: string | null } | null } | null;
        }>()
    : { data: null };
  const sondage = ligne?.sondages_dispos ?? null;

  return (
    <div className="mx-auto flex max-w-md flex-col gap-6 px-4 py-10">
      <Link href="/" aria-label="Accueil">
        <Logo iconSize={44} />
      </Link>
      <Card className="flex flex-col gap-4">
        {!ligne || !sondage ? (
          <>
            <h1 className="text-lg font-semibold">Lien invalide</h1>
            <p className="text-sm text-text-muted">Ce lien n&apos;existe pas ou la demande a été retirée.</p>
          </>
        ) : (
          <>
            <h1 className="text-lg font-semibold">Bonjour {formatPrenom(ligne.figurants?.prenom)} 👋</h1>
            <p className="text-sm text-text">
              Es-tu disponible pour le tournage « {projetNomPublic(sondage.projets, "notre tournage")} » ? Réponds pour
              chaque date, puis envoie. Ce n&apos;est pas encore une convocation.
            </p>
            {sondage.message && <p className="whitespace-pre-wrap rounded-xl border border-border-strong bg-ink p-3 text-sm text-text">{sondage.message}</p>}
            <ReponseSondage token={token} dates={[...sondage.dates].sort()} dejaRepondu={!!ligne.repondu_le} disposInitiales={ligne.dispos ?? []} />
          </>
        )}
      </Card>
    </div>
  );
}
