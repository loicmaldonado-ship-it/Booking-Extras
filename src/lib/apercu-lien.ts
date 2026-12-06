import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAnnoncePhotoUrl } from "@/lib/projets/annonce-photo";
import { projetNomPublic } from "@/lib/projets/types";

// Aperçu d'un lien partagé (WhatsApp, iMessage, mail…) : le projet plutôt que le site en général (demande de Loïc,
// 06/12/2026). Titre = « <quoi> — <projet> », photo d'annonce du projet si elle existe (sinon le logo du site).
// Le nom du projet passe par projetNomPublic : un projet confidentiel n'apparaît que sous son nom de code.
export async function apercuProjet(
  projetId: string | null | undefined,
  { quoi, description, robots }: { quoi: string; description?: string; robots?: Metadata["robots"] }
): Promise<Metadata> {
  const supabase = createAdminClient();
  const { data: projet } = projetId
    ? await supabase
        .from("projets")
        .select("nom, confidentiel, nom_code, annonce_photo_storage_path")
        .eq("id", projetId)
        .maybeSingle<{ nom: string; confidentiel: boolean; nom_code: string | null; annonce_photo_storage_path: string | null }>()
    : { data: null };
  return apercu({
    titre: projet ? `${quoi} — ${projetNomPublic(projet)}` : quoi,
    description,
    imageUrl: getAnnoncePhotoUrl(supabase, projet?.annonce_photo_storage_path),
    robots,
  });
}

export function apercu({
  titre,
  description,
  imageUrl,
  robots,
}: {
  titre: string;
  description?: string;
  imageUrl?: string | null;
  robots?: Metadata["robots"];
}): Metadata {
  return {
    title: titre,
    description,
    robots,
    // openGraph remplace en entier celui du layout : on redonne le type, la langue et le nom du site.
    openGraph: {
      type: "website",
      locale: "fr_FR",
      siteName: "Booking Extras",
      title: titre,
      description,
      ...(imageUrl ? { images: [{ url: imageUrl }] } : {}),
    },
    twitter: { card: imageUrl ? "summary_large_image" : "summary", title: titre, description },
  };
}
