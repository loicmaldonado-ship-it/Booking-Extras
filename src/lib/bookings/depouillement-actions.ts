"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkProjetAccess } from "@/lib/auth/session";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { isValidBookingDate } from "@/lib/bookings/drop-guard";
import type { EtatProjet } from "@/lib/bookings/depouillement";

// Import d'un dépouillement (voir depouillement.ts). Le PDF est lu dans le navigateur ; le serveur ne reçoit que ce
// que la personne a validé dans la fenêtre : des journées avec leurs besoins, et des dates de tournage pour des fiches
// du Casting. Il n'efface jamais rien : un besoin que le document ne demande plus reste en place.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const JOURNEES_MAX = 250;
const BESOINS_MAX = 80;
const ROLES_MAX = 600;

// Ce que le projet contient déjà : sert à montrer ce qui est nouveau, inchangé ou modifié.
export async function etatPourDepouillement(projetId: string): Promise<{ etat?: EtatProjet; error?: string }> {
  if (typeof projetId !== "string" || !UUID.test(projetId)) return { error: "Projet invalide." };
  const accessError = await checkProjetAccess(projetId);
  if (accessError) return { error: accessError };

  const supabase = createAdminClient();
  const [journees, fonctions, roles] = await Promise.all([
    supabase
      .from("journees")
      .select("date, total_requis, journee_besoins(fonction, quantite)")
      .eq("projet_id", projetId)
      .order("date")
      .limit(1000)
      .returns<{ date: string; total_requis: number | null; journee_besoins: { fonction: string; quantite: number }[] }[]>(),
    supabase.from("projet_fonctions").select("nom").eq("projet_id", projetId).limit(1000).returns<{ nom: string }[]>(),
    supabase
      .from("casting_roles")
      .select("id, nom, categorie_cachet, date_tournage, date_tournage_fin")
      .eq("projet_id", projetId)
      .order("ordre")
      .order("created_at")
      .limit(1000)
      .returns<{ id: string; nom: string; categorie_cachet: string | null; date_tournage: string | null; date_tournage_fin: string | null }[]>(),
  ]);
  if (journees.error || fonctions.error || roles.error) return { error: "Impossible de lire le projet. Réessaie." };
  // Qui est déjà booké, par journée : l'import change des besoins, il ne déplace personne — la fenêtre le dit.
  const { data: bookes, error: bookesError } = await fetchAll<{ date: string }>((from, to) =>
    supabase.from("bookings").select("date").eq("projet_id", projetId).neq("statut", "annulé").order("id").range(from, to)
  );
  if (bookesError) return { error: "Impossible de lire les bookings du projet. Réessaie." };
  const profils = new Map<string, number>();
  for (const b of bookes ?? []) profils.set(b.date, (profils.get(b.date) ?? 0) + 1);

  return {
    etat: {
      journees: (journees.data ?? []).map((j) => ({ date: j.date, total_requis: j.total_requis, besoins: j.journee_besoins ?? [], profils: profils.get(j.date) ?? 0 })),
      fonctions: (fonctions.data ?? []).map((f) => f.nom),
      roles: (roles.data ?? []).map((r) => ({ id: r.id, nom: r.nom, categorie: r.categorie_cachet, date_tournage: r.date_tournage, date_tournage_fin: r.date_tournage_fin })),
    },
  };
}

export type ChoixDepouillement = {
  journees: { date: string; besoins: { fonction: string; quantite: number }[] }[];
  roles: { id: string; debut: string; fin: string | null }[];
  // Fiches « Doublure » à créer au Casting, datées d'après le document (19/12/2026).
  nouvellesFiches?: { nom: string; debut: string; fin: string | null; episode: string | null }[];
};

export type ResultatDepouillement = {
  error?: string;
  journeesCreees?: number;
  journeesMisesAJour?: number;
  besoins?: number;
  fichesDatees?: number;
  fichesCreees?: number;
};

const normaliserNom = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

export async function appliquerDepouillement(projetId: string, choix: ChoixDepouillement): Promise<ResultatDepouillement> {
  if (typeof projetId !== "string" || !UUID.test(projetId)) return { error: "Projet invalide." };
  const journees = Array.isArray(choix?.journees) ? choix.journees : null;
  const roles = Array.isArray(choix?.roles) ? choix.roles : null;
  const nouvellesFiches = choix?.nouvellesFiches === undefined ? [] : Array.isArray(choix.nouvellesFiches) ? choix.nouvellesFiches : null;
  if (!journees || !roles || !nouvellesFiches) return { error: "Demande invalide." };
  if (journees.length === 0 && roles.length === 0 && nouvellesFiches.length === 0) return { error: "Rien n'est coché." };
  if (journees.length > JOURNEES_MAX || roles.length > ROLES_MAX || nouvellesFiches.length > ROLES_MAX) return { error: "Trop d'éléments d'un coup." };
  const nomsNouveaux = new Set<string>();
  for (const f of nouvellesFiches) {
    const nom = typeof f?.nom === "string" ? f.nom.trim() : "";
    if (!nom || nom.length > 120 || nomsNouveaux.has(normaliserNom(nom))) return { error: "Une nouvelle fiche du Casting est invalide." };
    nomsNouveaux.add(normaliserNom(nom));
    if (typeof f.debut !== "string" || !isValidBookingDate(f.debut)) return { error: "Une date de tournage est invalide." };
    if (f.fin !== null && (typeof f.fin !== "string" || !isValidBookingDate(f.fin) || f.fin < f.debut)) return { error: "Une date de fin de tournage est invalide." };
    if (f.episode !== null && (typeof f.episode !== "string" || f.episode.length > 120)) return { error: "Une nouvelle fiche du Casting est invalide." };
  }

  const dates = new Set<string>();
  for (const j of journees) {
    if (typeof j?.date !== "string" || !isValidBookingDate(j.date) || dates.has(j.date)) return { error: "Une date de journée est invalide." };
    dates.add(j.date);
    if (!Array.isArray(j.besoins) || j.besoins.length === 0 || j.besoins.length > BESOINS_MAX) return { error: "Les besoins d'une journée sont invalides." };
    const vues = new Set<string>();
    for (const b of j.besoins) {
      const nom = typeof b?.fonction === "string" ? b.fonction.trim() : "";
      if (!nom || nom.length > 120 || vues.has(nom.toLowerCase())) return { error: "Une fonction est invalide." };
      if (!Number.isInteger(b.quantite) || b.quantite <= 0 || b.quantite > 5000) return { error: `Quantité invalide pour « ${nom} ».` };
      vues.add(nom.toLowerCase());
    }
  }
  const ids = new Set<string>();
  for (const r of roles) {
    if (typeof r?.id !== "string" || !UUID.test(r.id) || ids.has(r.id)) return { error: "Une fiche du Casting est invalide." };
    ids.add(r.id);
    if (typeof r.debut !== "string" || !isValidBookingDate(r.debut)) return { error: "Une date de tournage est invalide." };
    if (r.fin !== null && (typeof r.fin !== "string" || !isValidBookingDate(r.fin) || r.fin < r.debut)) return { error: "Une date de fin de tournage est invalide." };
  }

  const accessError = await checkProjetAccess(projetId);
  if (accessError) return { error: accessError };
  const supabase = createAdminClient();

  let journeesCreees = 0;
  let besoins = 0;
  if (journees.length > 0) {
    const { data: deja, error: lectureError } = await supabase.from("journees").select("date").eq("projet_id", projetId).in("date", [...dates]);
    if (lectureError) return { error: "Impossible de vérifier les journées existantes. Réessaie." };
    const existantes = new Set((deja ?? []).map((j) => j.date));
    const aCreer = [...dates].filter((d) => !existantes.has(d));
    if (aCreer.length > 0) {
      const { error } = await supabase.from("journees").upsert(aCreer.map((date) => ({ projet_id: projetId, date })), { onConflict: "projet_id,date", ignoreDuplicates: true });
      if (error) return { error: "Impossible de créer les journées. Réessaie." };
    }
    journeesCreees = aCreer.length;

    const { data: lignes, error: idsError } = await supabase.from("journees").select("id, date").eq("projet_id", projetId).in("date", [...dates]);
    if (idsError || !lignes || lignes.length !== dates.size) return { error: "Les journées ont été créées, mais pas leurs besoins. Relance l'import." };
    const idParDate = new Map(lignes.map((l) => [l.date, l.id]));

    // La base ramène chaque fonction à l'orthographe du projet avant de comparer : « badaud » rejoint « Badaud ».
    const { error: besoinsError } = await supabase.from("journee_besoins").upsert(
      journees.flatMap((j) => j.besoins.map((b) => ({ journee_id: idParDate.get(j.date)!, fonction: b.fonction.trim(), quantite: b.quantite }))),
      { onConflict: "journee_id,fonction" }
    );
    if (besoinsError) return { error: "Les journées sont là, mais leurs besoins n'ont pas pu être enregistrés. Relance l'import." };
    besoins = journees.reduce((s, j) => s + j.besoins.length, 0);

    // Le total de la journée suit le document (somme de ses besoins).
    for (const j of journees) {
      const total = j.besoins.reduce((s, b) => s + b.quantite, 0);
      const { error } = await supabase.from("journees").update({ total_requis: total }).eq("id", idParDate.get(j.date)!);
      if (error) return { error: "Un total de journée n'a pas pu être enregistré. Relance l'import." };
    }
  }

  let fichesDatees = 0;
  if (roles.length > 0) {
    const { data: duProjet, error: rolesError } = await supabase.from("casting_roles").select("id").eq("projet_id", projetId).in("id", [...ids]);
    if (rolesError) return { error: "Impossible de vérifier les fiches du Casting. Réessaie." };
    if ((duProjet ?? []).length !== ids.size) return { error: "Une fiche du Casting n'appartient pas à ce projet." };
    for (const r of roles) {
      const { error } = await supabase.from("casting_roles").update({ date_tournage: r.debut, date_tournage_fin: r.fin }).eq("id", r.id).eq("projet_id", projetId);
      if (error) return { error: "Une date de tournage n'a pas pu être enregistrée. Relance l'import." };
      fichesDatees++;
    }
  }

  // Nouvelles fiches « Doublure » : en dernier dans l'ordre du Casting, dans l'onglet de leur épisode s'il existe.
  // Une fiche du même nom déjà là (créée entre-temps) n'est pas recréée.
  let fichesCreees = 0;
  if (nouvellesFiches.length > 0) {
    const [{ data: onglets, error: ongletsError }, { data: existants, error: existantsError }] = await Promise.all([
      supabase.from("casting_onglets").select("id, nom").eq("projet_id", projetId),
      supabase.from("casting_roles").select("nom, ordre").eq("projet_id", projetId).limit(1000),
    ]);
    if (ongletsError || existantsError) return { error: "Impossible de lire le Casting du projet. Réessaie." };
    const ongletParNom = new Map((onglets ?? []).map((o) => [normaliserNom(o.nom), o.id]));
    const dejaLa = new Set((existants ?? []).map((r) => normaliserNom(r.nom)));
    let ordre = Math.max(-1, ...(existants ?? []).map((r) => r.ordre ?? -1)) + 1;
    for (const f of nouvellesFiches) {
      if (dejaLa.has(normaliserNom(f.nom))) continue;
      const { error } = await supabase.from("casting_roles").insert({
        projet_id: projetId,
        nom: f.nom.trim(),
        categorie_cachet: "doublure",
        ordre: ordre++,
        date_tournage: f.debut,
        date_tournage_fin: f.fin,
        onglet_id: f.episode ? (ongletParNom.get(normaliserNom(f.episode)) ?? null) : null,
      });
      if (error && error.code !== "23505") return { error: "Une fiche Doublure n'a pas pu être créée. Relance l'import." };
      if (!error) fichesCreees++;
    }
  }

  revalidatePath("/bookings");
  revalidatePath("/bookings/documents");
  revalidatePath("/casting");
  revalidatePath("/");
  return { journeesCreees, journeesMisesAJour: journees.length - journeesCreees, besoins, fichesDatees, fichesCreees };
}
