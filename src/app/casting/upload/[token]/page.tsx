import type { Metadata } from "next";
import { apercu, apercuProjet } from "@/lib/apercu-lien";
import { formatPrenom } from "@/lib/noms";
import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { Card } from "@/components/ui/card";
import { Logo } from "@/components/ui/logo";
import { CastingUploadForm } from "@/components/casting/casting-upload-form";
import type { FicheCasting } from "@/lib/casting/fiche";
import { formatDateLong } from "@/lib/format-date";

// Marge de sécurité pour les Server Actions de cette page (génération d'URL
// signée, finalisation) — elles ne reçoivent plus de fichier volumineux
// (upload direct vers Supabase Storage depuis le navigateur), donc ça ne
// devrait jamais approcher cette limite, mais coûte rien à fixer large.
export const maxDuration = 30;


export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const { data: entry } = await createAdminClient()
    .from("casting_entries")
    .select("casting_roles(nom, projet_id)")
    .eq("request_token", token)
    .maybeSingle<{ casting_roles: { nom: string; projet_id: string } | null }>();
  const role = entry?.casting_roles;
  if (!role) return apercu({ titre: "Casting — Booking Extras", robots: { index: false, follow: false } });
  return apercuProjet(role.projet_id, {
    quoi: `Casting « ${role.nom} »`,
    description: "Envoie tes photos et vidéos pour ce rôle.",
    robots: { index: false, follow: false },
  });
}

export default async function CastingUploadPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const supabase = createAdminClient();

  const { data: entry } = await supabase
    .from("casting_entries")
    .select(
      "id, submitted_at, figurants(prenom, cree_via_casting, date_naissance, genre, code_postal, ville, taille_cm, poids_kg, pointure, veste, pantalon), casting_roles(nom, nb_videos, photo_labels, demande_bande_demo, date_limite_envoi, questions)"
    )
    .eq("request_token", token)
    .maybeSingle<{
      id: string;
      submitted_at: string | null;
      figurants: ({ prenom: string; cree_via_casting: boolean } & FicheCasting) | null;
      casting_roles: {
        nom: string;
        nb_videos: number;
        photo_labels: string[];
        demande_bande_demo: boolean;
        date_limite_envoi: string | null;
        questions: string[];
      } | null;
    }>();

  if (!entry) {
    return (
      <Card className="flex flex-col gap-2">
        <h1 className="text-lg font-semibold">Lien introuvable</h1>
        <p className="text-sm text-text-muted">Ce lien n&apos;est plus valide.</p>
      </Card>
    );
  }

  const dateLimite = entry.casting_roles?.date_limite_envoi ?? null;
  // Venu·e par le lien casting sans compte : on propose (sans obliger) d'en
  // créer un, indispensable pour postuler aux annonces.
  const proposerCompte = !!entry.figurants?.cree_via_casting;
  const deadlinePassed = !!dateLimite && dateLimite < new Date().toISOString().slice(0, 10);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Logo iconSize={44} />
        <h1 className="mt-4 text-2xl font-semibold">Bonjour {formatPrenom(entry.figurants?.prenom)}</h1>
        <p className="mt-1 text-text-muted">
          {entry.casting_roles
            ? `Pour le rôle « ${entry.casting_roles.nom} », envoie-nous ce qui est demandé ci-dessous.`
            : "Envoie une courte vidéo de présentation (et des photos si tu veux) pour ta candidature."}
        </p>
        {dateLimite && !entry.submitted_at && !deadlinePassed && (
          <p className="mt-1 text-sm text-coral">Merci de nous répondre avant le {formatDateLong(dateLimite)}.</p>
        )}
      </div>

      {entry.submitted_at ? (
        <Card className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold text-turquoise">Déjà envoyé</h2>
          <p className="text-sm text-text-muted">
            Tout a bien été reçu. L&apos;équipe de casting te recontacte si besoin.
          </p>
          {proposerCompte && <InviteCompte />}
        </Card>
      ) : deadlinePassed ? (
        <Card className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold text-danger">Délai dépassé</h2>
          <p className="text-sm text-text-muted">
            La date limite d&apos;envoi ({formatDateLong(dateLimite!)}) est passée. Contacte l&apos;équipe de
            casting si tu penses qu&apos;il s&apos;agit d&apos;une erreur.
          </p>
        </Card>
      ) : (
        <CastingUploadForm
          token={token}
          nbVideos={entry.casting_roles?.nb_videos ?? 1}
          photoLabels={entry.casting_roles?.photo_labels ?? []}
          demandeBandeDemo={entry.casting_roles?.demande_bande_demo ?? false}
          apresEnvoi={proposerCompte ? <InviteCompte /> : null}
          questions={entry.casting_roles?.questions ?? []}
          fiche={{
            date_naissance: entry.figurants?.date_naissance ?? null,
            genre: entry.figurants?.genre ?? null,
            code_postal: entry.figurants?.code_postal ?? null,
            ville: entry.figurants?.ville ?? null,
            taille_cm: entry.figurants?.taille_cm ?? null,
            poids_kg: entry.figurants?.poids_kg ?? null,
            pointure: entry.figurants?.pointure !== null && entry.figurants?.pointure !== undefined ? Number(entry.figurants.pointure) : null,
            veste: entry.figurants?.veste ?? null,
            pantalon: entry.figurants?.pantalon ?? null,
          }}
        />
      )}
    </div>
  );
}

function InviteCompte() {
  return (
    <div className="mt-2 flex flex-col gap-2 rounded-xl border border-border bg-ink px-4 py-3 text-sm">
      <p>
        Envie de recevoir d&apos;autres propositions ? Crée ton compte Booking Extras (gratuit) : il te permet de
        postuler aux annonces de figuration en quelques clics.
      </p>
      <Link href="/compte/inscription" className="self-start font-semibold text-coral hover:underline">
        Créer mon compte →
      </Link>
    </div>
  );
}
