import Link from "next/link";
import { cn } from "@/lib/cn";
import { CATEGORIE_CACHET_LABELS, type CategorieCachet } from "@/lib/casting/types";

const CATEGORIES = Object.keys(CATEGORIE_CACHET_LABELS) as CategorieCachet[];

// Onglets du Casting : Rôles, Silhouettes, Doublures… et 📅 Présentiel, outil du casting rangé au même endroit.
export function CastingOngletsNav({
  actif,
  comptes,
  nbJourneesPresentiel,
  jours = [],
  lienJournees = true,
}: {
  // Une catégorie, la page des journées, ou un jour de présentiel (« 2026-12-17 »).
  actif: CategorieCachet | "presentiel" | string;
  comptes: Record<CategorieCachet, { roles: number; profils: number }>;
  nbJourneesPresentiel: number;
  // Jours de présentiel (09/12/2026) : dans la même rangée que les catégories, pour ne pas empiler les onglets.
  jours?: { date: string; label: string; n: number }[];
  // Sur le Casting, les journées se gèrent dans le panneau « 📅 Présentiel » : pas d'onglet vers une autre page.
  lienJournees?: boolean;
}) {
  const classe = (estActif: boolean) =>
    cn(
      "rounded-full border px-4 py-2 text-sm font-semibold",
      estActif ? "border-coral bg-coral text-ink" : "border-border-strong text-text hover:border-coral"
    );
  return (
    <nav className="flex flex-wrap gap-2" aria-label="Onglets du casting">
      {CATEGORIES.map((c) => (
        <Link key={c} href={`/casting?cat=${c}`} aria-current={actif === c ? "page" : undefined} className={classe(actif === c)}>
          {CATEGORIE_CACHET_LABELS[c]}s · {comptes[c].roles}
          <span className={cn("ml-1.5 text-xs font-medium", actif === c ? "text-ink/80" : "text-text-muted")}>
            ({comptes[c].profils} profil{comptes[c].profils > 1 ? "s" : ""})
          </span>
        </Link>
      ))}
      {jours.length > 0 && <span aria-hidden className="mx-1 w-px self-stretch bg-border-strong" />}
      {jours.map((j) => (
        <Link key={j.date} href={`/casting?jour=${j.date}`} aria-current={actif === j.date ? "page" : undefined} className={classe(actif === j.date)}>
          📅 {j.label}
          <span className={cn("ml-1.5 text-xs font-medium", actif === j.date ? "text-ink/80" : "text-text-muted")}>
            ({j.n} profil{j.n > 1 ? "s" : ""})
          </span>
        </Link>
      ))}
      {lienJournees && (
      <Link href="/casting/presentiel" aria-current={actif === "presentiel" ? "page" : undefined} className={classe(actif === "presentiel")}>
        {jours.length > 0 ? "⚙ Journées et créneaux" : "📅 Présentiel"}
        <span className={cn("ml-1.5 text-xs font-medium", actif === "presentiel" ? "text-ink/80" : "text-text-muted")}>
          ({nbJourneesPresentiel} journée{nbJourneesPresentiel > 1 ? "s" : ""})
        </span>
      </Link>
      )}
    </nav>
  );
}

// Comptes des onglets (rôles et profils par catégorie) pour une page qui ne charge pas tout le casting.
export async function comptesOnglets(
  supabase: ReturnType<typeof import("@/lib/supabase/admin").createAdminClient>,
  projetId: string
): Promise<Record<CategorieCachet, { roles: number; profils: number }>> {
  const [{ data: roles }, { data: entrees }] = await Promise.all([
    supabase.from("casting_roles").select("id, categorie_cachet").eq("projet_id", projetId),
    supabase.from("casting_entries").select("role_id").eq("projet_id", projetId).limit(5000),
  ]);
  const categorieDe = new Map((roles ?? []).map((r) => [r.id as string, r.categorie_cachet as CategorieCachet]));
  const res = Object.fromEntries(CATEGORIES.map((c) => [c, { roles: 0, profils: 0 }])) as Record<CategorieCachet, { roles: number; profils: number }>;
  for (const r of roles ?? []) if (res[r.categorie_cachet as CategorieCachet]) res[r.categorie_cachet as CategorieCachet].roles++;
  for (const e of entrees ?? []) {
    const c = categorieDe.get(e.role_id as string);
    if (c) res[c].profils++;
  }
  return res;
}
