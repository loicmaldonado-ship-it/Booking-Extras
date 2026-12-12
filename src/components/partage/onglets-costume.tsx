import Link from "@/components/ui/lien";
import { createAdminClient } from "@/lib/supabase/admin";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { sortiesDuProjet } from "@/lib/bookings/sorties";
import { cleSortie, visibleCostumeProjet } from "@/lib/bookings/sorties-regles";
import { accueilLien, VOLETS_COSTUME, type VoletCostume } from "@/lib/partage/data";
import type { Lang } from "@/lib/i18n/partage";
import { cn } from "@/lib/cn";

// Les trois onglets de l'espace costume. Repris tels quels en haut des trombis et des fiches : on ne quitte jamais
// l'espace, on change seulement d'onglet.
export const ONGLETS_COSTUME: Record<VoletCostume, { icone: string; fr: string; en: string; aideFr: string; aideEn: string }> = {
  documents: {
    icone: "📋",
    fr: "Booking",
    en: "Booking",
    aideFr: "Le booking jour par jour : uniquement les personnes confirmées, mis à jour en direct, avec le trombi et les fiches mensuration à télécharger.",
    aideEn: "The booking day by day: confirmed people only, always up to date, with head shots and measurement sheets to download.",
  },
  tenues: {
    icone: "👚",
    fr: "Propositions de tenues",
    en: "Outfit proposals",
    aideFr: "Les tenues proposées en photo par les figurant·es confirmé·es : valide, mets « à revoir » ou écris à la personne.",
    aideEn: "Outfits proposed in photos by the confirmed extras: approve, flag for review or write to the person.",
  },
  essayages: {
    icone: "👗",
    fr: "Essayages",
    en: "Fittings",
    aideFr: "Le planning des essayages jour par jour, avec les fiches à télécharger.",
    aideEn: "The fitting schedule day by day, with sheets to download.",
  },
};

async function compter(projetId: string): Promise<Record<VoletCostume, number>> {
  const supabase = createAdminClient();
  const [journees, aVoir, essayages, sorties] = await Promise.all([
    supabase.from("journees").select("id", { count: "exact", head: true }).eq("projet_id", projetId),
    fetchAll<{ tenue_demandes: { figurant_id: string; date: string } | null }>((from, to) =>
      supabase
        .from("tenue_photos")
        .select("tenue_demandes(figurant_id, date)")
        .eq("projet_id", projetId)
        .eq("statut", "a_voir")
        .order("id")
        .range(from, to)
        .returns<{ tenue_demandes: { figurant_id: string; date: string } | null }[]>()
    ),
    fetchAll<{ figurant_id: string }>((from, to) =>
      supabase.from("essayages").select("figurant_id").eq("projet_id", projetId).in("statut", ["confirmé", "fait"]).order("id").range(from, to)
    ),
    sortiesDuProjet(projetId),
  ]);
  // Mêmes règles que les onglets : seules les personnes confirmées comptent.
  return {
    documents: journees.count ?? 0,
    tenues: (aVoir.data ?? []).filter((p) => p.tenue_demandes && sorties.confirmesParCle.has(cleSortie(p.tenue_demandes.figurant_id, p.tenue_demandes.date))).length,
    essayages: (essayages.data ?? []).filter((e) => visibleCostumeProjet(sorties, e.figurant_id)).length,
  };
}

// Ce que dit le chiffre de chaque onglet, en toutes lettres (jamais la couleur seule).
function libelleCompte(volet: VoletCostume, n: number, lang: Lang) {
  if (lang === "en") {
    if (volet === "documents") return `${n} day${n > 1 ? "s" : ""}`;
    if (volet === "tenues") return `${n} to review`;
    return `${n} fitting${n > 1 ? "s" : ""}`;
  }
  if (volet === "documents") return `${n} journée${n > 1 ? "s" : ""}`;
  if (volet === "tenues") return `${n} à regarder`;
  return `${n} essayage${n > 1 ? "s" : ""}`;
}

export async function OngletsCostume({
  token,
  projetId,
  actif,
  lang,
  apercu = false,
}: {
  token: string;
  projetId: string;
  actif: VoletCostume;
  lang: Lang;
  apercu?: boolean;
}) {
  const comptes = await compter(projetId);
  return (
    <nav className="print-hide flex flex-wrap gap-2 border-b-2 border-border-strong pb-3" aria-label={lang === "en" ? "Sections" : "Rubriques"}>
      {VOLETS_COSTUME.map((v) => {
        const courant = v === actif;
        return (
          <Link
            key={v}
            href={accueilLien(token, v, true, lang, apercu)}
            aria-current={courant ? "page" : undefined}
            className={cn(
              "flex flex-col rounded-2xl border-2 px-4 py-2 text-sm font-semibold transition-colors",
              courant ? "border-text bg-coral text-ink" : "border-border-strong bg-ink text-text hover:border-text"
            )}
          >
            <span>
              {ONGLETS_COSTUME[v].icone} {ONGLETS_COSTUME[v][lang]}
            </span>
            <span className={cn("text-xs font-medium", courant ? "text-ink" : "text-text-muted")}>{libelleCompte(v, comptes[v], lang)}</span>
          </Link>
        );
      })}
    </nav>
  );
}
