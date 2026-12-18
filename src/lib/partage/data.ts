import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import type { PartageType, CategorieLien } from "@/lib/partage/actions";

export async function getSiteOrigin() {
  const requestHeaders = await headers();
  const host = requestHeaders.get("host");
  const protocol = host?.startsWith("localhost") || host?.startsWith("127.0.0.1") ? "http" : "https";
  return `${protocol}://${host}`;
}

// Les trois volets que le lien costume ouvre avec son seul jeton.
export const VOLETS_COSTUME = ["documents", "tenues", "essayages"] as const;
export type VoletCostume = (typeof VOLETS_COSTUME)[number];

// Types de lien acceptés pour une page : le sien, et le lien costume quand la page est l'un de ses trois volets.
export function typesAcceptes(type: PartageType): PartageType[] {
  return (VOLETS_COSTUME as readonly string[]).includes(type) ? [type, "costume"] : [type];
}

// Page d'accueil d'un lien : la page costume (sur le bon onglet) quand le jeton est celui d'un lien costume.
export function accueilLien(token: string, volet: VoletCostume, costume: boolean, lang?: string, apercu = false) {
  const suite = [lang ? `lang=${lang}` : "", apercu ? "apercu=1" : ""].filter(Boolean).join("&");
  if (costume) return `/partage/costume/${token}?onglet=${volet}${suite ? `&${suite}` : ""}`;
  return `/partage/${volet}/${token}${suite ? `?${suite}` : ""}`;
}

// Trombi ou fiches mensuration d'une journée, sur un lien Documents ou costume.
// `telecharger` : la page s'ouvre et son PDF part tout seul (bouton « Télécharger » de l'aperçu du booking).
// `filtre` (14/12/2026) : une seule catégorie (silhouettes, doublures, figurant·es) ou, pour les fiches, une seule
// personne.
export function adresseDocument(
  token: string,
  doc: "trombis" | "fiches",
  date: string,
  lang?: string,
  apercu = false,
  telecharger = false,
  filtre: { famille?: string | null; profil?: string | null } = {}
) {
  return `/partage/documents/${token}/${doc}?date=${date}${lang ? `&lang=${lang}` : ""}${apercu ? "&apercu=1" : ""}${
    filtre.famille ? `&famille=${filtre.famille}` : ""
  }${filtre.profil ? `&profil=${filtre.profil}` : ""}${telecharger ? "&telecharger=1" : ""}`;
}

// Journée d'un lien Documents ou costume, dans l'aperçu du booking.
export function adresseJournee(token: string, date: string, costume: boolean, lang?: string, apercu = false) {
  const suite = `date=${date}${lang ? `&lang=${lang}` : ""}${apercu ? "&apercu=1" : ""}`;
  return costume ? `/partage/costume/${token}?onglet=documents&${suite}` : `/partage/documents/${token}?${suite}`;
}

export async function resolvePartageToken(token: string, type: PartageType) {
  const supabase = createAdminClient();
  const { data: lien } = await supabase
    .from("partage_liens")
    .select("projet_id, type")
    .eq("token", token)
    .in("type", typesAcceptes(type))
    .maybeSingle();

  if (!lien) return null;

  const { data: projet } = await supabase
    .from("projets")
    .select("id, nom, confidentiel, nom_code, realisateur, societe_production")
    .eq("id", lien.projet_id)
    .single();

  // lienCostume : la page est ouverte par le lien costume (retour vers ses onglets).
  return projet ? { ...projet, lienCostume: lien.type === "costume" } : null;
}

// Catégorie couverte par un lien casting : null = tout le casting.
export async function getCategorieLienCasting(token: string): Promise<CategorieLien> {
  const { data, error } = await createAdminClient().from("partage_liens").select("categorie").eq("token", token).eq("type", "casting").maybeSingle();
  if (error || !data) throw new Error("Lien de casting indisponible.");
  return data.categorie as CategorieLien;
}

export async function getPartageTitreByToken(token: string, type: PartageType) {
  const supabase = createAdminClient();
  const { data } = await supabase.from("partage_liens").select("titre").eq("token", token).eq("type", type).maybeSingle();
  return data?.titre ?? null;
}

export type CastingDocsVisibility = {
  listeArtistique: boolean;
  fichesRoles: boolean;
  distribution: boolean;
  fichesRolesMasquerContact: boolean;
};

export async function getCastingDocsVisibility(projetId: string, categorie: CategorieLien = null): Promise<CastingDocsVisibility> {
  const supabase = createAdminClient();
  const base = supabase
    .from("partage_liens")
    .select("liste_artistique_visible, fiches_roles_visible, distribution_visible, fiches_roles_masquer_contact")
    .eq("projet_id", projetId)
    .eq("type", "casting");
  const { data } = await (categorie ? base.eq("categorie", categorie) : base.is("categorie", null)).maybeSingle();
  return {
    listeArtistique: data?.liste_artistique_visible ?? false,
    fichesRoles: data?.fiches_roles_visible ?? false,
    distribution: data?.distribution_visible ?? false,
    fichesRolesMasquerContact: data?.fiches_roles_masquer_contact ?? false,
  };
}

export async function getCastingDocsVisibilityByToken(token: string): Promise<CastingDocsVisibility> {
  const supabase = createAdminClient();
  const { data } = await supabase
    .from("partage_liens")
    .select("liste_artistique_visible, fiches_roles_visible, distribution_visible, fiches_roles_masquer_contact")
    .eq("token", token)
    .eq("type", "casting")
    .maybeSingle();
  return {
    listeArtistique: data?.liste_artistique_visible ?? false,
    fichesRoles: data?.fiches_roles_visible ?? false,
    distribution: data?.distribution_visible ?? false,
    fichesRolesMasquerContact: data?.fiches_roles_masquer_contact ?? false,
  };
}

// Ce que le·la réal voit et peut faire sur le lien casting (réglé côté
// équipe, par lien).
export type OptionsReel = {
  age: boolean;
  ville: boolean;
  // Langues parlées du profil (18/12/2026).
  langues: boolean;
  taille: boolean;
  mensurations: boolean;
  reponses: boolean;
  avis: boolean;
  commentairesProfil: boolean;
};

export const OPTIONS_REEL_PAR_DEFAUT: OptionsReel = {
  age: true,
  ville: false,
  langues: false,
  taille: true,
  mensurations: true,
  reponses: true,
  avis: true,
  commentairesProfil: true,
};

export const COLONNES_OPTIONS_REEL: Record<keyof OptionsReel, string> = {
  age: "reel_afficher_age",
  ville: "reel_afficher_ville",
  langues: "reel_afficher_langues",
  taille: "reel_afficher_taille",
  mensurations: "reel_afficher_mensurations",
  reponses: "reel_afficher_reponses",
  avis: "reel_avis",
  commentairesProfil: "reel_commentaires_profil",
};

export async function getReelOptions(filtre: { token: string } | { projetId: string; categorie?: CategorieLien }): Promise<OptionsReel> {
  let q = createAdminClient()
    .from("partage_liens")
    .select(Object.values(COLONNES_OPTIONS_REEL).join(", "))
    .eq("type", "casting");
  if ("token" in filtre) q = q.eq("token", filtre.token);
  else {
    q = q.eq("projet_id", filtre.projetId);
    q = filtre.categorie ? q.eq("categorie", filtre.categorie) : q.is("categorie", null);
  }
  const { data, error } = await q.maybeSingle<Record<string, boolean>>();
  if (error) throw new Error("Impossible de consulter les options du lien réal.");
  if (!data) {
    if ("token" in filtre) throw new Error("Lien de casting indisponible.");
    return OPTIONS_REEL_PAR_DEFAUT;
  }
  return Object.fromEntries(
    (Object.keys(COLONNES_OPTIONS_REEL) as (keyof OptionsReel)[]).map((k) => [k, data[COLONNES_OPTIONS_REEL[k]] ?? OPTIONS_REEL_PAR_DEFAUT[k]])
  ) as OptionsReel;
}

// Réglages des liens Documents et Essayages : ce que le lien montre (le nom, les photos et les mensurations le sont
// toujours) et ce que les visiteurs peuvent faire. Même principe que les options du lien réal.
export type OptionsDoc = {
  contacts: boolean;
  age: boolean;
  ville: boolean;
  autresDates: boolean;
  notes: boolean;
  commentairesProfil: boolean;
};

export const OPTIONS_DOC_PAR_DEFAUT: OptionsDoc = {
  contacts: true,
  age: true,
  ville: true,
  autresDates: true,
  notes: true,
  commentairesProfil: true,
};

export const COLONNES_OPTIONS_DOC: Record<keyof OptionsDoc, string> = {
  contacts: "doc_afficher_contacts",
  age: "doc_afficher_age",
  ville: "doc_afficher_ville",
  autresDates: "doc_afficher_autres_dates",
  notes: "doc_afficher_notes",
  commentairesProfil: "doc_commentaires_profil",
};

export type TypeLienDoc = "documents" | "essayages" | "costume" | "tenues";

export async function getDocOptions(filtre: { token: string; type: TypeLienDoc } | { projetId: string; type: TypeLienDoc }): Promise<OptionsDoc> {
  // Par jeton : le lien du type demandé, ou le lien costume qui ouvre ce volet (ses réglages sont sur sa propre ligne).
  let q = createAdminClient().from("partage_liens").select(Object.values(COLONNES_OPTIONS_DOC).join(", "));
  q = "token" in filtre
    ? q.eq("token", filtre.token).in("type", typesAcceptes(filtre.type))
    : q.eq("type", filtre.type).eq("projet_id", filtre.projetId).is("categorie", null);
  const { data, error } = await q.maybeSingle<Record<string, boolean>>();
  if (error) throw new Error("Impossible de consulter les réglages du lien.");
  if (!data) {
    // Un lien public sans ligne n'existe pas : ne jamais retomber sur « tout montrer ».
    if ("token" in filtre) throw new Error("Lien indisponible.");
    return OPTIONS_DOC_PAR_DEFAUT;
  }
  return Object.fromEntries(
    (Object.keys(COLONNES_OPTIONS_DOC) as (keyof OptionsDoc)[]).map((k) => [k, data[COLONNES_OPTIONS_DOC[k]] ?? OPTIONS_DOC_PAR_DEFAUT[k]])
  ) as OptionsDoc;
}

type ProjetPublic = {
  id: string;
  nom: string;
  confidentiel: boolean;
  nom_code: string | null;
  realisateur: string | null;
  societe_production: string | null;
};

export type DocumentsShareContext = {
  projet: ProjetPublic;
  // Non-null when the link is scoped to a single journée: overrides any
  // ?date= tampering so a journée-scoped link can never browse other dates.
  dateLock: string | null;
  showContacts: boolean;
  // Ouvert par le lien costume : le retour mène à ses onglets.
  costume: boolean;
  // Réglages du lien. Lien d'une journée : seul le choix « avec / sans contacts » fait à sa création existe, le reste
  // est montré comme avant et les commentaires par profil n'y sont pas proposés.
  options: OptionsDoc;
};

// Resolves a trombis/fiches share token against either the whole-project
// link (partage_liens, contacts shown unless the team turned them off) or a single-journée link
// (partage_journee_liens, contacts visibility chosen at creation time).
export async function resolveDocumentsShareToken(token: string): Promise<DocumentsShareContext | null> {
  const supabase = createAdminClient();

  const { data: journeeLien } = await supabase
    .from("partage_journee_liens")
    .select("projet_id, date, show_contacts")
    .eq("token", token)
    .maybeSingle();

  if (journeeLien) {
    const { data: projet } = await supabase
      .from("projets")
      .select("id, nom, confidentiel, nom_code, realisateur, societe_production")
      .eq("id", journeeLien.projet_id)
      .single();
    if (!projet) return null;
    return {
      projet,
      dateLock: journeeLien.date,
      showContacts: journeeLien.show_contacts,
      costume: false,
      options: { ...OPTIONS_DOC_PAR_DEFAUT, contacts: journeeLien.show_contacts, commentairesProfil: false },
    };
  }

  const projet = await resolvePartageToken(token, "documents");
  if (!projet) return null;
  const options = await getDocOptions({ token, type: "documents" });
  return { projet, dateLock: null, showContacts: options.contacts, costume: projet.lienCostume, options };
}
