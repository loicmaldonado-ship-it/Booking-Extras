"use server";

import { getCurrentProfile } from "@/lib/auth/session";
import { lirePage, telechargerPhoto } from "@/lib/casting/page-comedien";

export type ApercuSite = { titre: string | null; description: string | null; image: string | null; url: string };

// Aperçu du site d'une agence, lu côté serveur (mêmes protections que l'import des pages de comédien·nes : pas
// d'adresse interne, taille limitée). L'image passe par le serveur : la page n'affiche pas d'image d'un autre site.
export async function apercuSiteAgent(url: string): Promise<{ error?: string; apercu?: ApercuSite }> {
  if (!(await getCurrentProfile())) return { error: "Non autorisé." };
  let cible: URL;
  try {
    cible = new URL(url);
    if (!["http:", "https:"].includes(cible.protocol)) throw new Error();
  } catch {
    return { error: "Adresse du site invalide." };
  }
  const { page, urlFinale, error } = await lirePage(cible.toString());
  if (error || !page) return { error: error ?? "Le site ne répond pas." };
  let image: string | null = null;
  for (const src of page.images.slice(0, 3)) {
    const octets = await telechargerPhoto(src).catch(() => null);
    if (octets && octets.length < 1_500_000) {
      image = `data:image/jpeg;base64,${octets.toString("base64")}`;
      break;
    }
  }
  return {
    apercu: {
      titre: page.site || page.titre,
      description: page.description?.slice(0, 400) ?? null,
      image,
      url: urlFinale ?? cible.toString(),
    },
  };
}
