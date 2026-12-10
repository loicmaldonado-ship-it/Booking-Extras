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
// La photo du véhicule n'est pas une photo de la personne : elle n'est dans la galerie que si l'annonce demande le
// véhicule (`vehicule`), et alors en dernier, nommée « Véhicule » (10/12/2026 : des voitures fermaient les galeries).
export function galeriePartenaire(
  photos: { type: string; url: string | null; projet_id: string | null }[] | undefined,
  projetId: string | null | undefined,
  options: { vehicule?: boolean } = {}
): GalleryPhoto[] {
  const rang = (type: string) => (type === "portrait" ? 0 : type === "vehicule" ? 2 : 1);
  return (photos ?? [])
    .filter((p) => p.url && (p.type !== "tenue" || p.projet_id === projetId) && (p.type !== "vehicule" || options.vehicule === true))
    .sort((a, b) => rang(a.type) - rang(b.type))
    .map((p) => ({ src: p.url!, alt: p.type === "vehicule" ? "Véhicule" : (LIBELLES[p.type] ?? "Photo") }));
}
