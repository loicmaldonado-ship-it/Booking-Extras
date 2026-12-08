"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { checkProjetAccess } from "@/lib/auth/session";
import { checkVisibleFigurants } from "@/lib/figurants/access";
import { assemblerVcf, construireVcard } from "@/lib/export/vcard";
import { sanitizeFilenamePart } from "@/lib/export/xlsx";
import { comparerNoms } from "@/lib/noms";
import { projetNomPublic } from "@/lib/projets/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_PROFILS = 500;

type LigneEntree = {
  id: string;
  projet_id: string;
  figurant_id: string;
  casting_roles: { nom: string } | null;
  projets: { nom: string; confidentiel: boolean; nom_code: string | null } | null;
  figurants: {
    prenom: string;
    nom: string;
    telephone: string | null;
    email: string | null;
    agent_nom: string | null;
    agent_email: string | null;
    agent_telephone: string | null;
    agent_agence: string | null;
  } | null;
};

// Cartes de contact (.vcf) des profils sélectionnés dans un rôle du casting : une carte par personne, avec le rôle
// (et l'agent s'il y en a un) en note. Les profils sans téléphone ni email sont comptés à part, pas inventés.
// `presentiel` : les identifiants sont ceux des cartes d'une journée de casting présentiel (08/12/2026).
export async function genererVcardsCasting(
  entryIds: string[],
  source: "casting" | "presentiel" = "casting"
): Promise<{ error?: string; nom?: string; contenu?: string; nbCartes?: number; nbSansContact?: number }> {
  if (!Array.isArray(entryIds) || entryIds.length === 0) return { error: "Aucun profil sélectionné." };
  const ids = Array.from(new Set(entryIds));
  if (ids.length > MAX_PROFILS) return { error: `${MAX_PROFILS} profils au maximum par export.` };
  if (ids.some((id) => typeof id !== "string" || !UUID.test(id))) return { error: "Sélection invalide." };

  const supabase = createAdminClient();
  const personne = "projets(nom, confidentiel, nom_code), figurants(prenom, nom, telephone, email, agent_nom, agent_email, agent_telephone, agent_agence)";
  const { data, error } =
    source === "presentiel"
      ? await supabase
          .from("casting_presentiel_entries")
          .select(`id, projet_id, figurant_id, casting_roles!casting_presentiel_entries_role_id_fkey(nom), ${personne}`)
          .in("id", ids)
          .returns<LigneEntree[]>()
      : await supabase
          .from("casting_entries")
          .select(`id, projet_id, figurant_id, casting_roles(nom), ${personne}`)
          .in("id", ids)
          .returns<LigneEntree[]>();
  if (error || !data || data.length !== ids.length) return { error: "Sélection introuvable. Recharge la page et réessaie." };

  for (const projetId of new Set(data.map((e) => e.projet_id))) {
    const refus = await checkProjetAccess(projetId);
    if (refus) return { error: refus };
  }
  const refusPersonnes = await checkVisibleFigurants(Array.from(new Set(data.map((e) => e.figurant_id))));
  if (refusPersonnes) return { error: refusPersonnes };

  const tries = data
    .filter((e) => e.figurants)
    .sort((a, b) => comparerNoms(a.figurants!, b.figurants!));
  const cartes: string[] = [];
  let sansContact = 0;
  for (const e of tries) {
    const f = e.figurants!;
    const agent = [f.agent_nom, f.agent_agence, f.agent_telephone, f.agent_email].filter((v): v is string => !!v);
    const note = [e.casting_roles?.nom ? `Rôle : ${e.casting_roles.nom}` : null, agent.length > 0 ? `Agent : ${agent.join(", ")}` : null]
      .filter((v): v is string => !!v)
      .join(" — ");
    const carte = construireVcard({
      prenom: f.prenom,
      nom: f.nom,
      telephone: f.telephone,
      email: f.email,
      organisation: projetNomPublic(e.projets) || null,
      note: note || null,
    });
    if (carte) cartes.push(carte);
    else sansContact += 1;
  }
  if (cartes.length === 0) return { error: "Aucun de ces profils n'a de téléphone ni d'email : rien à exporter." };

  // Nom du fichier : le projet, et le rôle si toute la sélection est dans le même.
  const roles = new Set(data.map((e) => e.casting_roles?.nom).filter(Boolean));
  const projetNom = projetNomPublic(data[0].projets);
  const nom = `${sanitizeFilenamePart(projetNom)}${roles.size === 1 ? `-${sanitizeFilenamePart(Array.from(roles)[0] as string)}` : ""}-contacts.vcf`;
  return { nom, contenu: assemblerVcf(cartes), nbCartes: cartes.length, nbSansContact: sansContact };
}
