// Pause déjeuner d'une journée de casting présentiel (16/12/2026, demande de Loïc : « que la pause déj soit notifiée
// sur le planning, on la met toujours à 13 h »). Fonctions sans base de données, testées à part.

export type Pause = { debut: string; fin: string };

export const PAUSE_PAR_DEFAUT: Pause = { debut: "13:00", fin: "14:00" };

const HEURE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function minutes(h: string): number {
  const [hh, mm] = h.slice(0, 5).split(":").map(Number);
  return hh * 60 + mm;
}

// « 13:00:00 » (base) ou « 13:00 » (formulaire) → « 13:00 ».
export function pauseDe(debut: string | null | undefined, fin: string | null | undefined): Pause | null {
  if (!debut || !fin) return null;
  return { debut: debut.slice(0, 5), fin: fin.slice(0, 5) };
}

// Lit la pause d'un formulaire : case « avec_pause » + « pause_debut » / « pause_fin ».
export function lirePause(fd: FormData): { pause: Pause | null } | { error: string } {
  if (fd.get("avec_pause") !== "on") return { pause: null };
  const debut = String(fd.get("pause_debut") ?? "").trim();
  const fin = String(fd.get("pause_fin") ?? "").trim();
  if (!HEURE.test(debut) || !HEURE.test(fin)) return { error: "Heures de la pause déjeuner invalides." };
  if (minutes(fin) <= minutes(debut)) return { error: "La fin de la pause déjeuner doit être après son début." };
  return { pause: { debut, fin } };
}

// Un créneau [debut, fin[ (en minutes) empiète-t-il sur la pause ?
export function chevauchePause(debut: number, fin: number, pause: Pause | null): boolean {
  if (!pause) return false;
  return debut < minutes(pause.fin) && fin > minutes(pause.debut);
}

// Heures de début des créneaux à générer : on saute la pause, l'après-midi reprend pile à la fin de la pause.
export function heuresDesCreneaux(debut: number, fin: number, duree: number, pause: Pause | null): number[] {
  const heures: number[] = [];
  for (let t = debut; t + duree <= fin; ) {
    if (chevauchePause(t, t + duree, pause)) {
      t = Math.max(t + duree, minutes(pause!.fin));
      continue;
    }
    heures.push(t);
    t += duree;
  }
  return heures;
}

// Où placer la pause dans la liste des créneaux (triés) : avant le premier qui commence à la fin de la pause ou après.
export function indexDeLaPause(creneaux: { heure_debut: string }[], pause: Pause): number {
  const i = creneaux.findIndex((c) => minutes(c.heure_debut) >= minutes(pause.debut));
  return i === -1 ? creneaux.length : i;
}
