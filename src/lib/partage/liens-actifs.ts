import { createAdminClient } from "@/lib/supabase/admin";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { lireParLots } from "@/lib/supabase/par-lots";
import { formatDateShort } from "@/lib/format-date";
import { COLONNES_OPTIONS_DOC, COLONNES_OPTIONS_REEL, OPTIONS_DOC_PAR_DEFAUT, OPTIONS_REEL_PAR_DEFAUT, type OptionsDoc, type OptionsReel } from "@/lib/partage/data";
import { resumeDoc, resumeJournee, resumeReel, type GenreLien, type LienActif } from "@/lib/partage/liens-actifs-regles";

// Tous les liens ouverts des projets donnés (null = tous les projets, pour un compte propriétaire), avec leur
// activité. À n'appeler qu'avec des projets auxquels la personne connectée a accès : lecture serveur, hors RLS.

const EN_LIGNE_MS = 70_000;
const CATEGORIES: Record<string, string> = { role: "Rôles", silhouette: "Silhouettes", doublure: "Doublures" };

type LignePartage = { id: string; projet_id: string; type: string; token: string; created_at: string | null; titre: string | null; categorie: string | null } & Record<string, unknown>;
type LigneJournee = { id: string; projet_id: string; date: string; show_contacts: boolean; token: string; created_at: string | null };
type LigneValidation = { id: string; token: string; projet_id: string; nom: string; created_at: string | null };

function options<T extends Record<string, boolean>>(ligne: Record<string, unknown>, colonnes: Record<keyof T, string>, defaut: T): T {
  return Object.fromEntries(
    (Object.keys(colonnes) as (keyof T)[]).map((k) => [k, typeof ligne[colonnes[k]] === "boolean" ? ligne[colonnes[k]] : defaut[k]])
  ) as T;
}

export async function chargerLiensActifs(projetIds: string[] | null, origin: string): Promise<LienActif[]> {
  if (projetIds !== null && projetIds.length === 0) return [];
  const supabase = createAdminClient();
  const colonnesPartage = `id, projet_id, type, token, created_at, titre, categorie, ${[...Object.values(COLONNES_OPTIONS_DOC), ...Object.values(COLONNES_OPTIONS_REEL)].join(", ")}`;

  // Par lots de projets (ou tout, pour un compte propriétaire) : jamais de liste coupée à 1000 lignes.
  async function lire<T>(table: string, colonnes: string): Promise<T[]> {
    const requete = (from: number, to: number, lot?: string[]) => {
      let q = supabase.from(table).select(colonnes).order("created_at").order("id").range(from, to);
      if (lot) q = q.in("projet_id", lot);
      return q.returns<T[]>();
    };
    const { data, error } = projetIds === null
      ? await fetchAll<T>((from, to) => requete(from, to))
      : await lireParLots<T>(projetIds, (lot, from, to) => requete(from, to, lot));
    if (error) throw new Error("Impossible de lire les liens de partage.");
    return data;
  }

  const [partages, journees, validations] = await Promise.all([
    lire<LignePartage>("partage_liens", colonnesPartage),
    lire<LigneJournee>("partage_journee_liens", "id, projet_id, date, show_contacts, token, created_at"),
    lire<LigneValidation>("liens_validation", "id, token, projet_id, nom, created_at"),
  ]);

  const ids = [...partages.map((l) => l.id), ...journees.map((l) => l.id), ...validations.map((l) => l.id)];
  const [visites, commentaires] = await Promise.all([
    lireParLots<{ lien_id: string; derniere_vue: string }>(ids, (lot, from, to) =>
      supabase.from("partage_visites").select("lien_id, derniere_vue").in("lien_id", lot).order("id").range(from, to)
    ),
    lireParLots<{ lien_id: string }>(ids, (lot, from, to) =>
      supabase.from("partage_commentaires").select("lien_id").in("lien_id", lot).order("id").range(from, to)
    ),
  ]);
  if (visites.error || commentaires.error) throw new Error("Impossible de lire le suivi des liens de partage.");

  const maintenant = Date.now();
  const activite = (id: string) => {
    const vues = visites.data.filter((v) => v.lien_id === id);
    return {
      visiteurs: vues.length,
      enLigne: vues.filter((v) => maintenant - new Date(v.derniere_vue).getTime() < EN_LIGNE_MS).length,
      commentaires: commentaires.data.filter((c) => c.lien_id === id).length,
      derniereVisite: vues.reduce<string | null>((max, v) => (!max || v.derniere_vue > max ? v.derniere_vue : max), null),
    };
  };

  const liens: LienActif[] = [];
  for (const l of partages) {
    const genre = l.type as GenreLien;
    const base = { cle: `partage-${l.id}`, genre, projetId: l.projet_id, creeLe: l.created_at, ...activite(l.id) };
    const adresse = `${origin}/partage/${l.type}/${l.token}`;
    if (genre === "costume" || genre === "documents" || genre === "essayages") {
      const o = options<OptionsDoc>(l, COLONNES_OPTIONS_DOC, OPTIONS_DOC_PAR_DEFAUT);
      liens.push({ ...base, titre: genre === "costume" ? "Lien costume" : genre === "documents" ? "Documents" : "Essayages", url: adresse, apercu: `${adresse}?apercu=1`, options: o, ...resumeDoc(genre, o) });
    } else if (genre === "tenues") {
      const o = options<OptionsDoc>(l, COLONNES_OPTIONS_DOC, OPTIONS_DOC_PAR_DEFAUT);
      liens.push({
        ...base,
        titre: "Propositions de tenues",
        url: adresse,
        apercu: `${adresse}?apercu=1`,
        options: o,
        montre: ["nom, photos de tenues, échanges avec la personne", ...(o.contacts ? ["téléphone et email"] : [])],
        masque: o.contacts ? [] : ["téléphone et email"],
      });
    } else if (genre === "casting") {
      const o = options<OptionsReel>(l, COLONNES_OPTIONS_REEL, OPTIONS_REEL_PAR_DEFAUT);
      const quoi = l.categorie ? CATEGORIES[l.categorie] ?? l.categorie : "Tout le casting";
      liens.push({ ...base, titre: `Lien réal — ${quoi}${l.titre ? ` (« ${l.titre} »)` : ""}`, categorie: l.categorie, url: adresse, apercu: `${adresse}?apercu=1`, ...resumeReel(o) });
    }
  }
  for (const j of journees) {
    const adresse = `${origin}/partage/documents/${j.token}`;
    liens.push({
      cle: `journee-${j.id}`,
      genre: "journee",
      projetId: j.projet_id,
      titre: `Journée du ${formatDateShort(j.date)}`,
      url: adresse,
      apercu: `${adresse}?apercu=1`,
      creeLe: j.created_at,
      date: j.date,
      avecContacts: j.show_contacts,
      ...resumeJournee(j.show_contacts),
      ...activite(j.id),
    });
  }
  for (const v of validations) {
    const adresse = `${origin}/partage/validation/${v.token}`;
    liens.push({
      cle: `validation-${v.id}`,
      genre: "validation",
      projetId: v.projet_id,
      titre: `Validation — ${v.nom}`,
      url: adresse,
      apercu: `${adresse}?apercu=1`,
      creeLe: v.created_at,
      validationId: v.id,
      montre: ["les profils choisis pour ce lien, avis et commentaires"],
      masque: [],
      ...activite(v.id),
    });
  }
  return liens;
}
