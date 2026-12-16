"use client";

// Onglets et recherche de la vue globale du Casting (16/12/2026, demandes de Loïc) :
// - les mêmes onglets que la page Casting principale : Rôles / Silhouettes / Doublures, puis les onglets du classeur
//   (📥 Sans onglet, 🗂️ onglets créés par l'équipe, 👥 Tous) ;
// - une recherche par nom de profil ou nom de rôle, qui cherche dans tous les onglets à la fois.
// Tout se fait sur la page, sans la recharger.
import { createContext, useContext, useState, type ReactNode } from "react";
import { Input } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { correspond, normaliser } from "@/lib/casting/recherche";
import { CATEGORIE_CACHET_LABELS, type CategorieCachet } from "@/lib/casting/types";
import type { EtatSelftape } from "@/lib/casting/vue-globale";

// Une personne du rôle, avec ce qu'il faut pour le tri : selftape reçue / pas reçue / présentiel, montrée au réal.
export type PersonneIndex = { nom: string; etat: EtatSelftape; reel: boolean };
export type IndexRole = { role: string; personnes: PersonneIndex[]; categorie: CategorieCachet; ongletId: string | null };
// Tri de la vue globale (16/12/2026, demande de Loïc) : une seule sorte de profils à la fois.
export type Tri = "reel" | "recue" | "pas_recue" | "presentiel";
const TRIS: { value: Tri; label: string }[] = [
  { value: "reel", label: "👁️ Montré·es au réal" },
  { value: "recue", label: "🎥 Selftape reçue" },
  { value: "pas_recue", label: "⏳ Selftape pas reçue" },
  { value: "presentiel", label: "📅 Présentiel" },
];
function garderTri(p: PersonneIndex, tri: Tri | null): boolean {
  if (!tri) return true;
  return tri === "reel" ? p.reel : p.etat === tri;
}
type Onglet = { id: string; nom: string };
// « all » = tous les rôles de la catégorie, « none » = rôles sans onglet, sinon l'id d'un onglet (comme le Casting).
type Vue = "all" | "none" | string;

const CATEGORIES = Object.keys(CATEGORIE_CACHET_LABELS) as CategorieCachet[];

type Filtre = { q: string; categorie: CategorieCachet; vue: Vue; tri: Tri | null };
const Contexte = createContext<Filtre>({ q: "", categorie: "role", vue: "all", tri: null });
// Dans un rôle trouvé par son nom, toutes ses personnes restent affichées.
const RoleTrouve = createContext(false);

// Rôle dans l'onglet ouvert (sans recherche) ou trouvé par la recherche (partout).
function roleDansLaVue(r: IndexRole, f: Filtre): boolean {
  if (normaliser(f.q)) return correspond(r.role, f.q) || r.personnes.some((p) => correspond(p.nom, f.q));
  if (r.categorie !== f.categorie) return false;
  if (f.vue === "all") return true;
  if (f.vue === "none") return !r.ongletId;
  return r.ongletId === f.vue;
}
// Les personnes affichées d'un rôle : la recherche (sauf si le rôle est trouvé par son nom), puis le tri.
function personnesAffichees(r: IndexRole, f: Filtre): PersonneIndex[] {
  const roleTrouve = normaliser(f.q) !== "" && correspond(r.role, f.q);
  return r.personnes.filter((p) => (roleTrouve || correspond(p.nom, f.q)) && garderTri(p, f.tri));
}
function roleAffiche(r: IndexRole, f: Filtre): boolean {
  return roleDansLaVue(r, f) && (!f.tri || personnesAffichees(r, f).length > 0);
}

export function RechercheVueGlobale({ index, onglets, children }: { index: IndexRole[]; onglets: Onglet[]; children: ReactNode }) {
  const [q, setQ] = useState("");
  const [categorie, setCategorie] = useState<CategorieCachet>(() => CATEGORIES.find((c) => index.some((r) => r.categorie === c)) ?? "role");
  const [vue, setVue] = useState<Vue>("all");
  const [tri, setTri] = useState<Tri | null>(null);
  const actif = normaliser(q) !== "";
  // Un onglet supprimé entre-temps : retour sur « Tous ».
  const vueEffective: Vue = vue === "all" || vue === "none" || onglets.some((o) => o.id === vue) ? vue : "all";
  const filtre: Filtre = { q, categorie, vue: vueEffective, tri };

  const roles = index.filter((r) => roleAffiche(r, filtre));
  const personnes = roles.reduce((n, r) => n + personnesAffichees(r, filtre).length, 0);
  // Combien de profils dans chaque tri, pour les rôles de l'onglet ouvert (ou de la recherche).
  const sansTri: Filtre = { ...filtre, tri: null };
  const dansLaVue = index.filter((r) => roleDansLaVue(r, sansTri)).flatMap((r) => personnesAffichees(r, sansTri));
  const nbTri = (t: Tri) => dansLaVue.filter((p) => garderTri(p, t)).length;

  const dansCategorie = index.filter((r) => r.categorie === categorie);
  const sansOnglet = dansCategorie.filter((r) => !r.ongletId).length;
  const nbDans = (id: string) => dansCategorie.filter((r) => r.ongletId === id).length;

  const pastille = (c: CategorieCachet) => {
    const estActif = !actif && categorie === c;
    const rolesC = index.filter((r) => r.categorie === c);
    const profils = rolesC.reduce((n, r) => n + r.personnes.length, 0);
    return (
      <button
        key={c}
        type="button"
        aria-pressed={estActif}
        onClick={() => {
          setCategorie(c);
          setVue("all");
          setQ("");
        }}
        className={cn(
          "rounded-full border px-4 py-2 text-sm font-semibold max-sm:shrink-0 max-sm:whitespace-nowrap",
          estActif ? "border-coral bg-coral text-ink" : "border-border-strong text-text hover:border-coral"
        )}
      >
        {CATEGORIE_CACHET_LABELS[c]}s · {rolesC.length}
        <span className={cn("ml-1.5 text-xs font-medium", estActif ? "text-ink/80" : "text-text-muted")}>
          ({profils} profil{profils > 1 ? "s" : ""})
        </span>
      </button>
    );
  };

  // Un onglet du classeur : mêmes onglets arrondis que la page Casting.
  const onglet = (id: Vue, label: ReactNode, n: number) => {
    const estActif = !actif && vueEffective === id;
    return (
      <button
        key={id}
        type="button"
        aria-pressed={estActif}
        onClick={() => {
          setVue(id);
          setQ("");
        }}
        className={cn(
          "-mb-0.5 flex items-center gap-1.5 rounded-t-xl border-2 px-3.5 py-2 text-sm font-medium transition-colors",
          estActif ? "border-border border-b-ink bg-ink text-text" : "border-transparent text-text-muted hover:bg-ink-raised hover:text-text"
        )}
      >
        {label}
        <span className={cn("rounded-full px-1.5 py-0.5 text-[11px] tabular-nums", estActif ? "bg-coral/15 text-coral" : "bg-ink-raised-2")}>{n}</span>
      </button>
    );
  };

  return (
    <Contexte.Provider value={filtre}>
      <nav
        className="flex flex-wrap gap-2 max-sm:-mx-1 max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:px-1 max-sm:pb-1"
        aria-label="Catégories du casting"
      >
        {CATEGORIES.map(pastille)}
      </nav>
      <nav aria-label="Onglets du casting" className="flex flex-wrap items-end gap-1 border-b-2 border-border">
        {onglets.length > 0 && sansOnglet > 0 && onglet("none", "📥 Sans onglet", sansOnglet)}
        {onglets.map((o) => onglet(o.id, `🗂️ ${o.nom}`, nbDans(o.id)))}
        {onglet("all", "👥 Tous", dansCategorie.length)}
      </nav>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="recherche-vue-globale" className="text-sm font-semibold">
          🔍 Rechercher un profil ou un rôle (dans tous les onglets)
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            id="recherche-vue-globale"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Prénom, nom ou nom du rôle"
            className="w-full max-w-md"
            autoComplete="off"
          />
          {actif && (
            <Button type="button" variant="secondary" taille="petit" onClick={() => setQ("")}>
              Effacer
            </Button>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Trier les profils">
        <span className="text-sm font-semibold">Afficher :</span>
        <button
          type="button"
          aria-pressed={!tri}
          onClick={() => setTri(null)}
          className={cn(
            "rounded-full border-2 px-3 py-1 text-sm font-semibold",
            !tri ? "border-text bg-text text-ink" : "border-border-strong text-text hover:border-text"
          )}
        >
          Tous les profils · {dansLaVue.length}
        </button>
        {TRIS.map((t) => (
          <button
            key={t.value}
            type="button"
            aria-pressed={tri === t.value}
            onClick={() => setTri(tri === t.value ? null : t.value)}
            className={cn(
              "rounded-full border-2 px-3 py-1 text-sm font-semibold",
              tri === t.value ? "border-text bg-text text-ink" : "border-border-strong text-text hover:border-text"
            )}
          >
            {t.label} · {nbTri(t.value)}
          </button>
        ))}
      </div>
      {(actif || tri) && (
        <p role="status" className="text-sm">
          {roles.length === 0
            ? "Aucun profil ne correspond."
            : `${personnes} profil${personnes > 1 ? "s" : ""} dans ${roles.length} rôle${roles.length > 1 ? "s" : ""}`}
        </p>
      )}
      {!actif && !tri && roles.length === 0 && index.length > 0 && (
        <p className="rounded-2xl border border-border-strong px-4 py-8 text-center text-text-muted">Aucun rôle dans cet onglet.</p>
      )}
      {children}
    </Contexte.Provider>
  );
}

// Un groupe (catégorie ou rôle) : caché quand rien dedans n'est dans l'onglet ouvert ou ne correspond à la recherche.
export function SiTrouve({ index, children }: { index: IndexRole[]; children: ReactNode }) {
  const f = useContext(Contexte);
  if (!index.some((r) => roleAffiche(r, f))) return null;
  const roleTrouve = index.length === 1 && normaliser(f.q) !== "" && correspond(index[0].role, f.q);
  return <RoleTrouve.Provider value={roleTrouve}>{children}</RoleTrouve.Provider>;
}

// Les personnes d'un rôle gardées par la recherche (toutes quand il n'y a pas de recherche ou que le rôle est trouvé)
// et par le tri.
export function useFiltrePersonne(): (p: PersonneIndex) => boolean {
  const { q, tri } = useContext(Contexte);
  const roleTrouve = useContext(RoleTrouve);
  return (p) => (roleTrouve || correspond(p.nom, q)) && garderTri(p, tri);
}
