import { tempsTravailLe } from "@/lib/minors/temps-travail";

// Rappel du temps de tournage autorisé pour un·e mineur·e, à l'âge qu'il ou elle aura le jour dit. Rien pour un adulte.
export function TempsTravailMineur({ naissance, date, compact = false, className = "" }: { naissance: string | null | undefined; date?: string; compact?: boolean; className?: string }) {
  const t = tempsTravailLe(naissance, date);
  if (!t) return null;
  const detail = [t.vacances ? `En période scolaire : ${t.ecole}. En vacances : ${t.vacances}.` : `${t.ecole}.`, `${t.repos}.`, `${t.nuit}.`, "Repas, maquillage/habillage, trajets et attente ne comptent pas."].join(" ");
  if (compact) return <div title={detail} className={`rounded-md border-2 border-border-strong px-1.5 py-0.5 text-left text-xs font-semibold text-text ${className}`}>🧒 Mineur·e ({t.tranche}) : {t.court}</div>;
  return <div className={`rounded-xl border-2 border-border-strong p-3 text-sm ${className}`}>
    <p className="font-semibold">⏱️ Temps de tournage autorisé ({t.tranche})</p>
    <ul className="mt-1 list-disc pl-5">
      {t.vacances ? <><li>En période scolaire : {t.ecole}</li><li>En vacances scolaires : {t.vacances}</li></> : <li>{t.ecole}</li>}
      <li>{t.repos}</li>
      <li>{t.nuit}</li>
      <li>Repas, maquillage/habillage, trajets et attente entre les prises ne comptent pas dans ce temps.</li>
    </ul>
  </div>;
}
