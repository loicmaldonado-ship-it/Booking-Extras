"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentProfile } from "@/lib/auth/session";
import { aAccesComplet } from "@/lib/auth/owner";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { CHAMPS_APTITUDES, LONGUEUR_MAX_APTITUDE, remplacerAptitude, type CleAptitude } from "@/lib/figurants/aptitudes";

// Fusion de variantes d'une langue, d'un sport ou d'une aptitude dans toute la Base Profils (« Fancais », « francais »
// → « Français ») : écran « Orthographes à harmoniser » de la Base Profils. Réservée aux comptes à accès complet, comme
// la Base Profils en libre service : la fusion touche des profils de toutes les équipes.
export async function fusionnerVariantesAptitude(
  cle: CleAptitude,
  variantes: string[],
  retenue: string
): Promise<{ error?: string; profils?: number }> {
  const profile = await getCurrentProfile();
  if (!aAccesComplet(profile)) return { error: "Réservé aux comptes à accès complet." };
  if (!CHAMPS_APTITUDES.some((c) => c.cle === cle)) return { error: "Liste inconnue." };
  const propre = typeof retenue === "string" ? retenue.replace(/\s+/g, " ").trim() : "";
  if (!propre || propre.length > LONGUEUR_MAX_APTITUDE) return { error: "Orthographe à garder invalide." };
  const liste = Array.isArray(variantes)
    ? Array.from(new Set(variantes.filter((v): v is string => typeof v === "string" && v.length > 0 && v.length <= LONGUEUR_MAX_APTITUDE)))
    : [];
  const aRemplacer = liste.filter((v) => v !== propre);
  if (aRemplacer.length === 0 || aRemplacer.length > 50) return { error: "Choisis au moins une variante à remplacer." };

  const supabase = createAdminClient();
  type Ligne = { id: string } & Partial<Record<CleAptitude, string[] | null>>;
  const { data: profils, error: lectureErreur } = await fetchAll<Ligne>((from, to) =>
    supabase.from("figurants").select(`id, ${cle}`).overlaps(cle, aRemplacer).order("id").range(from, to).returns<Ligne[]>()
  );
  if (lectureErreur) return { error: "Lecture des profils impossible. Réessaie." };

  const aEcrire = profils
    .map((p) => ({ id: p.id, apres: remplacerAptitude(p[cle] ?? [], aRemplacer, propre) }))
    .filter((p): p is { id: string; apres: string[] } => p.apres !== null);
  let modifies = 0;
  // Par paquets de 20 mises à jour en même temps.
  for (let i = 0; i < aEcrire.length; i += 20) {
    const paquet = aEcrire.slice(i, i + 20);
    const resultats = await Promise.all(
      paquet.map((p) => supabase.from("figurants").update({ [cle]: p.apres }).eq("id", p.id).select("id"))
    );
    for (const r of resultats) if (!r.error && r.data && r.data.length > 0) modifies++;
  }

  revalidatePath("/figurants");
  return { profils: modifies };
}
