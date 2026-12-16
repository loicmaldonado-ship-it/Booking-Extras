"use client";

// Recherche dans la vue globale du Casting (16/12/2026, demande de Loïc) : on tape un nom ou un rôle, seuls les
// rôles et les personnes qui correspondent restent affichés. Tout se fait sur la page, sans la recharger.
import { createContext, useContext, useState, type ReactNode } from "react";
import { Input } from "@/components/ui/field";
import { Button } from "@/components/ui/button";

export type IndexRole = { role: string; noms: string[] };

export function normaliser(t: string): string {
  return t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

// Chaque mot tapé doit se retrouver dans le texte (« camille vit » trouve « Camille VITESSE012 »).
export function correspond(texte: string, recherche: string): boolean {
  const q = normaliser(recherche);
  if (!q) return true;
  const t = normaliser(texte);
  return q.split(" ").every((mot) => t.includes(mot));
}

const Contexte = createContext("");
// Dans un rôle trouvé par son nom, toutes ses personnes restent affichées.
const RoleTrouve = createContext(false);

export function useRecherche() {
  return useContext(Contexte);
}

export function RechercheVueGlobale({ index, children }: { index: IndexRole[]; children: ReactNode }) {
  const [q, setQ] = useState("");
  const actif = normaliser(q) !== "";
  const roles = index.filter((r) => correspond(r.role, q) || r.noms.some((n) => correspond(n, q)));
  const personnes = index.reduce((n, r) => n + (correspond(r.role, q) ? r.noms.length : r.noms.filter((x) => correspond(x, q)).length), 0);
  return (
    <Contexte.Provider value={q}>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="recherche-vue-globale" className="text-sm font-semibold">
          🔍 Rechercher un profil ou un rôle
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
        {actif && (
          <span role="status" className="text-sm">
            {roles.length === 0
              ? "Aucun profil ni rôle ne correspond."
              : `${personnes} profil${personnes > 1 ? "s" : ""} dans ${roles.length} rôle${roles.length > 1 ? "s" : ""}`}
          </span>
        )}
      </div>
      {children}
    </Contexte.Provider>
  );
}

// Un groupe (catégorie ou rôle) : caché quand rien dedans ne correspond à la recherche.
export function SiTrouve({ index, children }: { index: IndexRole[]; children: ReactNode }) {
  const q = useRecherche();
  const visible = index.some((r) => correspond(r.role, q) || r.noms.some((n) => correspond(n, q)));
  if (!visible) return null;
  const roleTrouve = index.length === 1 && normaliser(q) !== "" && correspond(index[0].role, q);
  return <RoleTrouve.Provider value={roleTrouve}>{children}</RoleTrouve.Provider>;
}

// Une personne : cachée quand ni son nom ni son rôle ne correspondent.
export function useLigneVisible(nom: string): boolean {
  const q = useRecherche();
  const roleTrouve = useContext(RoleTrouve);
  return roleTrouve || correspond(nom, q);
}
