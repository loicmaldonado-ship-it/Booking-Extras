// Profil(s) proposé(s) pour une vidéo du bac, d'après son heure de tournage et les créneaux de la journée.
// Les heures des créneaux sont celles de Paris ; la date de tournage est en UTC.

export type ProfilJournee = {
  castingEntryId: string;
  nom: string;
  heureDebut: string | null; // « 10:00 »
  heureFin: string | null;
  // Pour la carte de la personne dans le bac (16/12/2026).
  prenomNom?: string;
  role?: string | null;
  portraitUrl?: string | null;
  videosRangees?: number;
};

export type Suggestion = {
  raison: "creneau" | "proche" | "autre-jour" | "inconnue" | "aucun";
  heure: string | null; // « 10h12 », heure de Paris
  jour: string | null; // « 2026-12-18 »
  profils: ProfilJournee[];
};

// Tolérance autour d'un créneau (retard, prise un peu avant l'heure).
const MARGE_MINUTES = 20;

export function heureDeParis(iso: string): { jour: string; hm: string } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("fr-FR", {
      timeZone: "Europe/Paris",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(iso))
      .map((p) => [p.type, p.value])
  );
  return { jour: `${parts.year}-${parts.month}-${parts.day}`, hm: `${parts.hour}:${parts.minute}` };
}

const minutes = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));

export function suggererProfils(filmeeLe: string | null, dateJournee: string, profils: ProfilJournee[]): Suggestion {
  if (!filmeeLe) return { raison: "inconnue", heure: null, jour: null, profils: [] };
  const { jour, hm } = heureDeParis(filmeeLe);
  const heure = hm.replace(":", "h");
  if (jour !== dateJournee) return { raison: "autre-jour", heure, jour, profils: [] };
  const t = minutes(hm);
  const avecCreneau = profils.filter((p) => p.heureDebut && p.heureFin);
  const dedans = avecCreneau.filter((p) => minutes(p.heureDebut!) <= t && t < minutes(p.heureFin!));
  if (dedans.length > 0) return { raison: "creneau", heure, jour, profils: dedans };
  // Sinon, le créneau le plus proche (dans la marge) : tous ses profils.
  let meilleur: number | null = null;
  for (const p of avecCreneau) {
    const ecart = t < minutes(p.heureDebut!) ? minutes(p.heureDebut!) - t : t - minutes(p.heureFin!);
    if (ecart <= MARGE_MINUTES && (meilleur === null || ecart < meilleur)) meilleur = ecart;
  }
  if (meilleur === null) return { raison: "aucun", heure, jour, profils: [] };
  const proches = avecCreneau.filter((p) => {
    const ecart = t < minutes(p.heureDebut!) ? minutes(p.heureDebut!) - t : t - minutes(p.heureFin!);
    return ecart === meilleur;
  });
  return { raison: "proche", heure, jour, profils: proches };
}
