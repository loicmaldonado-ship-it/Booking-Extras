// Rangement des profils d'un rôle du casting par « où en est la personne », comme le « Grouper par » de Bookings.
// Les statuts sont ceux des bookings, relabellisés pour le casting (voir CASTING_STATUT_OVERRIDES) :
// Incomplet = il manque des éléments · À traiter = tout reçu, à relire · Complet = relu par l'équipe, etc.
import type { BookingStatut } from "@/lib/bookings/types";
import { CASTING_STATUTS, castingStatutLabel } from "./types";
import { ORDRE_COLONNES, PARTIES_ROLE, partieRole } from "./vue-globale";

// Ordre « ce qui demande une action d'abord » : à relire, puis les relances et rappels, puis les incomplets
// (la balle est chez la personne), puis ce qui avance (complet, validé, confirmé), puis les sorties.
export const ORDRE_AVANCEMENT: BookingStatut[] = [
  "envoyé",
  "creneau_propose",
  "a_relancer",
  "doit_rappeler",
  "a_rappeler",
  "proposé",
  "attente_selftape",
  "attente_reponse_booking",
  "attente_validation",
  "valide",
  "confirmé",
  "indisponible",
  "a_annuler",
  "annulé",
  "a_rebooker",
];

// « A envoyé sa selftape » (13/12/2026, demande de Loïc) : la personne a terminé son envoi (date d'envoi posée).
// Rouvrir son envoi efface cette date : elle n'est alors plus comptée comme envoyée.
export function selftapeEnvoyee(e: { submitted_at?: string | null }): boolean {
  return !!e.submitted_at;
}

// Dans un groupe, celles et ceux qui ont envoyé leur selftape remontent en tête ; l'ordre reçu (alphabétique) est
// gardé dans chaque moitié.
export function envoyesDabord<T extends { submitted_at?: string | null }>(
  entries: T[],
): T[] {
  return [
    ...entries.filter(selftapeEnvoyee),
    ...entries.filter((e) => !selftapeEnvoyee(e)),
  ];
}

export type GroupeStatut<T> = {
  statut: BookingStatut;
  label: string;
  tone: string;
  entries: T[];
};

// Un groupe par statut présent, dans l'ordre d'avancement ; à l'intérieur d'un groupe, les selftapes envoyées
// d'abord, puis l'ordre reçu (alphabétique côté serveur). Un statut inconnu irait en fin de liste plutôt que d'être perdu. Avec
// `tousLesStatuts`, les statuts sans profil ont aussi leur groupe (vide) : tous les statuts restent visibles et
// choisissables, même quand personne n'y est encore.
export function grouperParStatut<
  T extends { statut: BookingStatut; submitted_at?: string | null },
>(entries: T[], options: { tousLesStatuts?: boolean } = {}): GroupeStatut<T>[] {
  const parStatut = new Map<BookingStatut, T[]>();
  for (const e of entries)
    parStatut.set(e.statut, [...(parStatut.get(e.statut) ?? []), e]);
  const connus = ORDRE_AVANCEMENT.filter(
    (s) => options.tousLesStatuts || parStatut.has(s),
  );
  const inconnus = Array.from(parStatut.keys()).filter(
    (s) => !ORDRE_AVANCEMENT.includes(s),
  );
  return [...connus, ...inconnus].map((statut) => ({
    statut,
    label: castingStatutLabel(statut),
    tone: CASTING_STATUTS.find((s) => s.value === statut)?.tone ?? "default",
    entries: envoyesDabord(parStatut.get(statut) ?? []),
  }));
}

export type Rangement = "reel" | "statut" | "nom" | "mode";

// Rangement « Selftape / Présentiel » (10/12/2026, demande de Loïc) : d'abord les selftapes, puis le présentiel jour
// par jour (dans l'ordre du calendrier, chaque jour trié par heure de passage), puis les présentiels pas encore placés.
// L'ordre reçu (alphabétique) est gardé dans chaque groupe et à heure égale.
export type GroupeMode<T> = {
  cle: string;
  label: string;
  tone: string;
  entries: T[];
};
export type PlaceMode = {
  date: string;
  dateLabel: string;
  heureDebut: string | null;
};

export function grouperParMode<
  T extends { mode: string; submitted_at?: string | null },
>(entries: T[], placeDe: (e: T) => PlaceMode | null): GroupeMode<T>[] {
  const selftape: T[] = [];
  const nonPlaces: T[] = [];
  const parJour = new Map<
    string,
    { label: string; entries: { e: T; heure: string | null; i: number }[] }
  >();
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
    const jour = parJour.get(place.date) ?? {
      label: place.dateLabel,
      entries: [],
    };
    jour.entries.push({ e, heure: place.heureDebut, i });
    parJour.set(place.date, jour);
  });
  const groupes: GroupeMode<T>[] = [];
  if (selftape.length > 0)
    groupes.push({
      cle: "selftape",
      label: "🎥 Selftape",
      tone: "default",
      entries: envoyesDabord(selftape),
    });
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
    groupes.push({
      cle: `presentiel:${date}`,
      label: `📅 Présentiel · ${jour.label}`,
      tone: "bleu",
      entries: tries.map((x) => x.e),
    });
  }
  if (nonPlaces.length > 0) {
    groupes.push({
      cle: "presentiel:aucun",
      label: "📅 Présentiel · jour pas encore choisi",
      tone: "bleu",
      entries: nonPlaces,
    });
  }
  return groupes;
}

// Rangement « Lien réal / selftape » (16/12/2026, demande de Loïc : « que la page principale Casting se trie de la même
// manière » que la vue globale) : 👁️ dans le lien réal, puis, pas encore présenté·es au réal, 🎥 selftape reçue,
// ⏳ pas reçue, 📅 présentiel. Dans chaque partie : par statut (ordre de la vue globale), puis l'ordre reçu (alphabétique).
const TON_PARTIE: Record<string, string> = {
  reel: "turquoise",
  recue: "coral",
  pas_recue: "yellow",
  presentiel: "violet",
};
export function grouperParPartie<
  T extends {
    statut: BookingStatut;
    visible_partage?: boolean | null;
    mode?: string | null;
    submitted_at?: string | null;
  },
>(entries: T[]): GroupeMode<T>[] {
  const rang = (st: BookingStatut) => {
    const i = ORDRE_COLONNES.indexOf(st);
    return i === -1 ? ORDRE_COLONNES.length : i;
  };
  return PARTIES_ROLE.map(({ value, titre }) => ({
    cle: value,
    label: titre,
    tone: TON_PARTIE[value],
    entries: entries
      .map((e, i) => ({ e, i }))
      .filter(({ e }) => partieRole(e) === value)
      .sort((a, b) => rang(a.e.statut) - rang(b.e.statut) || a.i - b.i)
      .map(({ e }) => e),
  })).filter((g) => g.entries.length > 0);
}
