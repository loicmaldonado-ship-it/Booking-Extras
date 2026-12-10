// Rangement des profils d'un rôle du casting par « où en est la personne », comme le « Grouper par » de Bookings.
// Les statuts sont ceux des bookings, relabellisés pour le casting (voir CASTING_STATUT_OVERRIDES) :
// Incomplet = il manque des éléments · À traiter = tout reçu, à relire · Complet = relu par l'équipe, etc.
import type { BookingStatut } from "@/lib/bookings/types";
import { CASTING_STATUTS, castingStatutLabel } from "./types";

// Ordre « ce qui demande une action d'abord » : à relire, puis les relances et rappels, puis les incomplets
// (la balle est chez la personne), puis ce qui avance (complet, validé, confirmé), puis les sorties.
export const ORDRE_AVANCEMENT: BookingStatut[] = [
  "envoyé",
  "creneau_propose",
  "a_relancer",
  "doit_rappeler",
  "a_rappeler",
  "proposé",
  "attente_reponse_booking",
  "attente_validation",
  "valide",
  "confirmé",
  "indisponible",
  "a_annuler",
  "annulé",
  "a_rebooker",
];

export type GroupeStatut<T> = { statut: BookingStatut; label: string; tone: string; entries: T[] };

// Un groupe par statut présent, dans l'ordre d'avancement ; à l'intérieur d'un groupe, l'ordre reçu est conservé
// (alphabétique côté serveur). Un statut inconnu irait en fin de liste plutôt que d'être perdu. Avec
// `tousLesStatuts`, les statuts sans profil ont aussi leur groupe (vide) : tous les statuts restent visibles et
// choisissables, même quand personne n'y est encore.
export function grouperParStatut<T extends { statut: BookingStatut }>(
  entries: T[],
  options: { tousLesStatuts?: boolean } = {}
): GroupeStatut<T>[] {
  const parStatut = new Map<BookingStatut, T[]>();
  for (const e of entries) parStatut.set(e.statut, [...(parStatut.get(e.statut) ?? []), e]);
  const connus = ORDRE_AVANCEMENT.filter((s) => options.tousLesStatuts || parStatut.has(s));
  const inconnus = Array.from(parStatut.keys()).filter((s) => !ORDRE_AVANCEMENT.includes(s));
  return [...connus, ...inconnus].map((statut) => ({
    statut,
    label: castingStatutLabel(statut),
    tone: CASTING_STATUTS.find((s) => s.value === statut)?.tone ?? "default",
    entries: parStatut.get(statut) ?? [],
  }));
}

export type Rangement = "statut" | "nom" | "mode";

// Rangement « Selftape / Présentiel » (10/12/2026, demande de Loïc) : d'abord les selftapes, puis le présentiel jour
// par jour (dans l'ordre du calendrier, chaque jour trié par heure de passage), puis les présentiels pas encore placés.
// L'ordre reçu (alphabétique) est gardé dans chaque groupe et à heure égale.
export type GroupeMode<T> = { cle: string; label: string; tone: string; entries: T[] };
export type PlaceMode = { date: string; dateLabel: string; heureDebut: string | null };

export function grouperParMode<T extends { mode: string }>(entries: T[], placeDe: (e: T) => PlaceMode | null): GroupeMode<T>[] {
  const selftape: T[] = [];
  const nonPlaces: T[] = [];
  const parJour = new Map<string, { label: string; entries: { e: T; heure: string | null; i: number }[] }>();
  entries.forEach((e, i) => {
    if (e.mode !== "presentiel") {
      selftape.push(e);
      return;
    }
    const place = placeDe(e);
    if (!place) {
      nonPlaces.push(e);
      return;
    }
    const jour = parJour.get(place.date) ?? { label: place.dateLabel, entries: [] };
    jour.entries.push({ e, heure: place.heureDebut, i });
    parJour.set(place.date, jour);
  });
  const groupes: GroupeMode<T>[] = [];
  if (selftape.length > 0) groupes.push({ cle: "selftape", label: "🎥 Selftape", tone: "default", entries: selftape });
  for (const date of Array.from(parJour.keys()).sort()) {
    const jour = parJour.get(date)!;
    const tries = [...jour.entries].sort((a, b) => {
      if (a.heure !== b.heure) {
        if (a.heure === null) return 1;
        if (b.heure === null) return -1;
        return a.heure < b.heure ? -1 : 1;
      }
      return a.i - b.i;
    });
    groupes.push({ cle: `presentiel:${date}`, label: `📅 Présentiel · ${jour.label}`, tone: "bleu", entries: tries.map((x) => x.e) });
  }
  if (nonPlaces.length > 0) {
    groupes.push({ cle: "presentiel:aucun", label: "📅 Présentiel · jour pas encore choisi", tone: "bleu", entries: nonPlaces });
  }
  return groupes;
}
