import { cn } from "@/lib/cn";
import { useNouveaux } from "@/components/ui/use-nouveaux";
import { AVIS_LIBELLES, AVIS_ORDRE, AVIS_SYMBOLES, type Avis, type AvisReel, type CompteAvis } from "@/lib/casting/avis";

// Avis du réal (lien réal) bien visibles dans le Casting (27/12/2026). Texte noir sur fond clair + contour de couleur,
// symbole et mot : lisible sans distinguer les couleurs.
export const AVIS_STYLE: Record<Avis, string> = {
  oui: "border-turquoise bg-turquoise/15",
  peut_etre: "border-yellow bg-yellow/30",
  non: "border-danger bg-danger/10",
};

// Résumé d'un rôle : « ✓ 2 Oui · ? 3 Peut-être · ✕ 1 Non » (seulement les sortes reçues).
export function ResumeAvisReel({ compte, className }: { compte: CompteAvis; className?: string }) {
  const sortes = AVIS_ORDRE.filter((a) => compte[a] > 0);
  if (sortes.length === 0) return null;
  return (
    <span className={cn("flex flex-wrap items-center gap-1.5", className)} aria-label="Avis du réal">
      <span className="text-xs font-bold text-text">🎬 Avis du réal :</span>
      {sortes.map((a) => (
        <span key={a} className={cn("rounded-md border-2 px-2 py-0.5 text-xs font-bold text-text tabular-nums", AVIS_STYLE[a])}>
          {AVIS_SYMBOLES[a]} {compte[a]} {AVIS_LIBELLES[a]}
        </span>
      ))}
    </span>
  );
}

// Sur la carte d'un profil : un bloc par réal, « ? Peut-être — Prénom ».
export function AvisReelProfil({ avis }: { avis: AvisReel[] }) {
  return <AvisReelPoses avis={avis} />;
}

// Un avis qui arrive (ou qui change) pendant que la page est ouverte se pose avec un petit rebond.
function AvisReelPoses({ avis }: { avis: AvisReel[] }) {
  const arrives = useNouveaux(avis.map((a) => `${a.nom}-${a.role}-${a.avis}`));
  if (avis.length === 0) return null;
  return (
    <div className="flex flex-col gap-1 self-start" aria-label="Avis du réal">
      <span className="text-xs font-bold text-text">🎬 Avis du réal</span>
      <div className="flex flex-wrap gap-1.5">
        {avis.map((a) => (
          <span
            key={`${a.nom}-${a.role}`}
            title={`${a.nom}${a.role ? ` (${a.role})` : ""} : ${AVIS_LIBELLES[a.avis]}`}
            className={cn("rounded-md border-2 px-2.5 py-1 text-sm font-bold text-text", AVIS_STYLE[a.avis], arrives.has(`${a.nom}-${a.role}-${a.avis}`) && "avis-pose")}
          >
            {AVIS_SYMBOLES[a.avis]} {AVIS_LIBELLES[a.avis]} <span className="font-medium">· {a.nom}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
