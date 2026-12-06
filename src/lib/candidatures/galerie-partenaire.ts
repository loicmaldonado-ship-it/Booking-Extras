import type { GalleryPhoto } from "@/components/ui/zoomable-image";

const LIBELLES: Record<string, string> = {
  portrait: "Portrait",
  pied: "En pied",
  selfie: "Selfie",
  tenue: "Essayage",
  autre: "Photo",
};

// Photos du ou de la partenaire d'un couple, pour « 📷 Ses photos » (Candidatures, Casting) : celles de sa fiche, sans
// les photos d'essayage d'autres projets. Portrait d'abord.
export function galeriePartenaire(
  photos: { type: string; url: string | null; projet_id: string | null }[] | undefined,
  projetId: string | null | undefined
): GalleryPhoto[] {
  return (photos ?? [])
    .filter((p) => p.url && (p.type !== "tenue" || p.projet_id === projetId))
    .sort((a, b) => Number(b.type === "portrait") - Number(a.type === "portrait"))
    .map((p) => ({ src: p.url!, alt: LIBELLES[p.type] ?? "Photo" }));
}
