import { nomComplet, trierParNom } from "@/lib/noms";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatDateLong } from "@/lib/format-date";

// Journée précédente/suivante (dans l'ordre chronologique des journées
// existantes du projet, pas juste date - 1 / date + 1) — pour la flèche de
// navigation sur la page d'une journée présentielle.
export async function getAdjacentPresentielDates(
  projetId: string,
  date: string
): Promise<{ prev: string | null; next: string | null }> {
  const supabase = createAdminClient();
  const { data } = await supabase
    .from("casting_presentiel_journees")
    .select("date")
    .eq("projet_id", projetId)
    .order("date", { ascending: true })
    .returns<{ date: string }[]>();

  const dates = data ?? [];
  const index = dates.findIndex((d) => d.date === date);
  if (index === -1) return { prev: null, next: null };
  return {
    prev: index > 0 ? dates[index - 1].date : null,
    next: index < dates.length - 1 ? dates[index + 1].date : null,
  };
}

export type PresentielJournee = {
  id: string;
  projet_id: string;
  date: string;
  lieu: string | null;
  numero: number;
  total: number;
  confirmes: number;
  valides: number;
};

export type PresentielCreneauAvecOccupants = {
  id: string;
  heure_debut: string;
  heure_fin: string;
  capacite: number;
  occupants: string[];
  // Genre de chaque occupant (même ordre), pour les compteurs F / H / NB des créneaux.
  genres: (string | null)[];
};

export type PresentielJourneeAvecCreneaux = {
  id: string;
  date: string;
  creneaux: PresentielCreneauAvecOccupants[];
  pause_debut?: string | null;
  pause_fin?: string | null;
};

// Version légère (pas de comptage bookings) pour le panneau "Envoyer au
// planning présentiel" depuis /casting — juste de quoi peupler les deux
// menus déroulants journée puis créneau, occupants compris pour repérer qui
// est déjà calé sur un créneau avant d'y en ajouter un·e de plus.
export async function getPresentielJourneesWithCreneaux(projetId: string): Promise<PresentielJourneeAvecCreneaux[]> {
  const supabase = createAdminClient();
  const { data: journees } = await supabase
    .from("casting_presentiel_journees")
    .select("id, date, pause_debut, pause_fin")
    .eq("projet_id", projetId)
    .order("date", { ascending: true });
  if (!journees || journees.length === 0) return [];

  const journeeIds = journees.map((j) => j.id);
  const [{ data: creneaux }, { data: entries }] = await Promise.all([
    supabase
      .from("casting_presentiel_creneaux")
      .select("id, journee_id, heure_debut, heure_fin, capacite")
      .in("journee_id", journeeIds)
      .order("heure_debut")
      .returns<{ id: string; journee_id: string; heure_debut: string; heure_fin: string; capacite: number }[]>(),
    supabase
      .from("casting_presentiel_entries")
      .select("creneau_id, figurants(prenom, nom, genre)")
      .in("journee_id", journeeIds)
      .not("creneau_id", "is", null)
      .returns<{ creneau_id: string | null; figurants: { prenom: string; nom: string; genre: string | null } | null }[]>(),
  ]);

  const occupantsByCreneau = new Map<string, string[]>();
  const genresByCreneau = new Map<string, (string | null)[]>();
  for (const e of trierParNom(entries ?? [], (x) => x.figurants)) {
    if (!e.creneau_id || !e.figurants) continue;
    const list = occupantsByCreneau.get(e.creneau_id) ?? [];
    list.push(nomComplet(e.figurants));
    occupantsByCreneau.set(e.creneau_id, list);
    genresByCreneau.set(e.creneau_id, [...(genresByCreneau.get(e.creneau_id) ?? []), e.figurants.genre]);
  }

  const creneauxByJournee = new Map<string, PresentielCreneauAvecOccupants[]>();
  for (const c of creneaux ?? []) {
    const list = creneauxByJournee.get(c.journee_id) ?? [];
    list.push({
      id: c.id,
      heure_debut: c.heure_debut,
      heure_fin: c.heure_fin,
      capacite: c.capacite,
      occupants: occupantsByCreneau.get(c.id) ?? [],
      genres: genresByCreneau.get(c.id) ?? [],
    });
    creneauxByJournee.set(c.journee_id, list);
  }

  return journees.map((j) => ({
    id: j.id,
    date: j.date,
    creneaux: creneauxByJournee.get(j.id) ?? [],
    pause_debut: j.pause_debut,
    pause_fin: j.pause_fin,
  }));
}

export type PresentielAssignment = {
  lieu: string | null;
  dateLabel: string;
  heureLabel: string | null;
  // Pour placer / déplacer le profil depuis sa carte du Casting et filtrer le Casting par jour.
  journeeId: string;
  creneauId: string | null;
  date: string;
  heureDebut: string | null;
  // Convocation envoyée depuis le Casting (10/12/2026) : même suivi que dans la journée.
  entryId: string;
  convocationEnvoyeeLe: string | null;
};

// Pour le composeur de la page Casting (rôles) : retrouve, pour chaque
// profil d'un rôle, où et quand son casting présentiel est programmé — afin
// de remplir {lieu} et {horaire} sans repasser par la page de la journée.
// Un seul aller-retour pour tout le projet plutôt qu'une requête par rôle.
export async function getPresentielAssignmentsByRole(
  projetId: string
): Promise<Map<string, Map<string, PresentielAssignment>>> {
  const supabase = createAdminClient();
  const { data: entries } = await supabase
    .from("casting_presentiel_entries")
    .select("id, figurant_id, role_id, journee_id, creneau_id, convocation_envoyee_le")
    .eq("projet_id", projetId)
    .not("role_id", "is", null)
    .returns<
      {
        id: string;
        figurant_id: string;
        role_id: string;
        journee_id: string;
        creneau_id: string | null;
        convocation_envoyee_le: string | null;
      }[]
    >();
  if (!entries || entries.length === 0) return new Map();

  const journeeIds = Array.from(new Set(entries.map((e) => e.journee_id)));
  const creneauIds = Array.from(new Set(entries.map((e) => e.creneau_id).filter((id): id is string => !!id)));

  const [{ data: journees }, { data: creneaux }] = await Promise.all([
    supabase.from("casting_presentiel_journees").select("id, date, lieu").in("id", journeeIds),
    creneauIds.length > 0
      ? supabase.from("casting_presentiel_creneaux").select("id, heure_debut, heure_fin").in("id", creneauIds)
      : Promise.resolve({ data: [] as { id: string; heure_debut: string; heure_fin: string }[] }),
  ]);

  const journeeById = new Map((journees ?? []).map((j) => [j.id, j]));
  const creneauById = new Map((creneaux ?? []).map((c) => [c.id, c]));

  const byRole = new Map<string, Map<string, PresentielAssignment>>();
  for (const e of entries) {
    const journee = journeeById.get(e.journee_id);
    if (!journee) continue;
    const creneau = e.creneau_id ? creneauById.get(e.creneau_id) : null;
    const roleMap = byRole.get(e.role_id) ?? new Map<string, PresentielAssignment>();
    roleMap.set(e.figurant_id, {
      lieu: journee.lieu,
      dateLabel: formatDateLong(journee.date),
      heureLabel: creneau ? `${creneau.heure_debut.slice(0, 5)} à ${creneau.heure_fin.slice(0, 5)}` : null,
      journeeId: e.journee_id,
      creneauId: creneau ? e.creneau_id : null,
      date: journee.date,
      heureDebut: creneau ? creneau.heure_debut.slice(0, 5) : null,
      entryId: e.id,
      convocationEnvoyeeLe: e.convocation_envoyee_le,
    });
    byRole.set(e.role_id, roleMap);
  }
  return byRole;
}

export async function getPresentielJournees(projetId?: string): Promise<PresentielJournee[]> {
  const supabase = createAdminClient();

  let journeesQuery = supabase
    .from("casting_presentiel_journees")
    .select("id, projet_id, date, lieu")
    .order("date", { ascending: true });
  if (projetId) journeesQuery = journeesQuery.eq("projet_id", projetId);

  let entriesQuery = supabase.from("casting_presentiel_entries").select("journee_id, statut");
  if (projetId) entriesQuery = entriesQuery.eq("projet_id", projetId);

  const [{ data: journeesRaw }, { data: entriesRaw }] = await Promise.all([
    journeesQuery,
    entriesQuery.returns<{ journee_id: string; statut: string }[]>(),
  ]);

  const counts = new Map<string, { total: number; confirmes: number; valides: number }>();
  for (const e of entriesRaw ?? []) {
    const existing = counts.get(e.journee_id) ?? { total: 0, confirmes: 0, valides: 0 };
    existing.total += 1;
    if (e.statut === "confirmé") existing.confirmes += 1;
    if (e.statut === "valide") existing.valides += 1;
    counts.set(e.journee_id, existing);
  }

  return (journeesRaw ?? []).map((j, i) => {
    const c = counts.get(j.id) ?? { total: 0, confirmes: 0, valides: 0 };
    return {
      id: j.id,
      projet_id: j.projet_id,
      date: j.date,
      lieu: j.lieu,
      numero: i + 1,
      total: c.total,
      confirmes: c.confirmes,
      valides: c.valides,
    };
  });
}
