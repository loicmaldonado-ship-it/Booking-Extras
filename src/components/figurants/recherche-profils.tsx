"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import { useBasculeGlissante } from "@/components/ui/use-bascule";
import Link from "@/components/ui/lien";
import { useRouter } from "next/navigation";
import { MapPin, Search, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { SelectMenu } from "@/components/ui/menu-choix";
import { adresseRecherche, compterCriteres, CLES_PLUS_FIXES } from "@/lib/figurants/recherche-panneau";

// Panneau de recherche de la Base Profils (10/12/2026, demande de Loïc : « reprends aussi le panneau de recherche »).
// Avant : une pile de onze champs en pleine largeur. Maintenant une barre : le nom et la ville en premier, le genre,
// l'âge, la taille et le poids sur une ligne, les menus en pastilles, le reste replié dans « Plus de critères ».
// Règle du site : ce qui se clique s'applique tout de suite ; ce qui se tape part avec Entrée ou « Rechercher ».

export type MenuCritere = { param: string; label: string; options: { value: string; label: string }[] };

const pastille =
  "rounded-full border-2 px-3 py-1.5 text-sm font-semibold outline-none transition-colors focus-visible:border-coral";
const eteinte = "border-border-strong bg-ink text-text hover:border-coral";
const allumee = "border-coral bg-coral text-ink";
const petitChamp =
  "w-14 rounded-md border border-border-strong bg-ink px-1 py-0.5 text-center text-sm font-medium text-text outline-none placeholder:text-text-muted/70 focus:border-coral [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none";
const champPlus =
  "w-full rounded-lg border border-border-strong bg-ink px-2.5 py-1.5 text-sm text-text outline-none placeholder:text-text-muted/70 focus:border-coral [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none";

export function RechercheProfils({
  valeurs,
  fixes,
  genres,
  menus,
  plages,
  textes,
  reinitHref,
}: {
  // Critères de l'adresse en cours.
  valeurs: Record<string, string | undefined>;
  // Ce qui ne se choisit pas ici mais doit rester dans l'adresse (type de profil, vue).
  fixes: { profil?: string | null; vue?: string | null };
  genres: string[];
  menus: MenuCritere[];
  // « Plus de critères » : mensurations en « de … à … », puis tailles de vêtements en texte libre.
  plages: { key: string; label: string }[];
  textes: { key: string; label: string }[];
  reinitHref: string;
}) {
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  const clesPlus = [...CLES_PLUS_FIXES, ...plages.flatMap((p) => [`${p.key}_min`, `${p.key}_max`]), ...textes.map((t) => t.key)];
  const [v, setV] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(valeurs).filter((e): e is [string, string] => typeof e[1] === "string"))
  );
  const plusActifs = compterCriteres(valeurs, clesPlus);
  const [plusOuvert, setPlusOuvert] = useState(plusActifs > 0);
  const total = compterCriteres(valeurs, Object.keys(valeurs));

  const taper = (cle: string) => (e: { target: { value: string } }) => setV((avant) => ({ ...avant, [cle]: e.target.value }));
  // Lance la recherche avec tout ce qui est rempli (y compris ce qui vient d'être tapé sans Entrée).
  function lancer(maj: Record<string, string> = {}) {
    const suivant = { ...v, ...maj };
    setV(suivant);
    demarrer(() => router.push(adresseRecherche(suivant, fixes)));
  }
  function envoyer(e: FormEvent) {
    e.preventDefault();
    lancer();
  }

  // Genre : le fond du choix glisse d'un bouton à l'autre.
  const bascule = useRef<HTMLDivElement>(null);
  useBasculeGlissante(bascule, valeurs.genre ?? "", "genre-base-profils");

  return (
    <form
      autoComplete="off"
      onSubmit={envoyer}
      role="search"
      aria-label="Chercher dans la Base Profils"
      className="carte-cascade flex flex-col gap-3 rounded-2xl border-2 border-border-strong bg-ink p-3 shadow-sm md:p-4"
    >
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex min-w-[16rem] flex-[3] items-center gap-2.5 rounded-full border-2 border-border-strong bg-ink px-4 py-2.5 focus-within:border-coral">
          <Search size={18} className="shrink-0 text-text" aria-hidden />
          <input
            type="search"
            name="q"
            aria-label="Nom, prénom, email ou téléphone"
            placeholder="Nom, prénom, email, téléphone…"
            value={v.q ?? ""}
            onChange={taper("q")}
            className="w-full bg-transparent text-base font-medium text-text outline-none placeholder:font-normal placeholder:text-text-muted/80 [&::-webkit-search-cancel-button]:hidden"
          />
        </label>
        <label className="flex min-w-[10rem] flex-1 items-center gap-2 rounded-full border-2 border-border-strong bg-ink px-4 py-2.5 focus-within:border-coral">
          <MapPin size={16} className="shrink-0 text-text" aria-hidden />
          <input
            name="ville"
            aria-label="Ville"
            placeholder="Ville"
            value={v.ville ?? ""}
            onChange={taper("ville")}
            className="w-full bg-transparent text-base text-text outline-none placeholder:text-text-muted/80"
          />
        </label>
        <Button type="submit" disabled={enCours}>
          {enCours ? "Recherche…" : "Rechercher"}
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div ref={bascule} className="bascule flex max-w-full overflow-x-auto rounded-full border-2 border-border-strong" role="group" aria-label="Genre">
          {[{ value: "", label: "Tous" }, ...genres.map((g) => ({ value: g, label: g }))].map((g) => {
            const actif = (valeurs.genre ?? "") === g.value;
            return (
              <button
                key={g.value || "tous"}
                type="button"
                aria-pressed={actif}
                onClick={() => lancer({ genre: g.value })}
                className={cn(
                  "whitespace-nowrap border-r border-border-strong px-2 py-1.5 text-xs font-semibold transition-colors last:border-r-0 sm:px-3 sm:text-sm",
                  actif ? "bg-coral text-ink" : "bg-ink text-text hover:bg-ink-raised"
                )}
              >
                {g.label}
              </button>
            );
          })}
        </div>
        <Plage
          nom="Âge"
          unite="ans"
          cleMin="age_min"
          cleMax="age_max"
          v={v}
          applique={!!(valeurs.age_min || valeurs.age_max)}
          taper={taper}
          effacer={() => lancer({ age_min: "", age_max: "" })}
        />
        <Plage
          nom="Taille"
          unite="cm"
          cleMin="taille_min"
          cleMax="taille_max"
          v={v}
          applique={!!(valeurs.taille_min || valeurs.taille_max)}
          taper={taper}
          effacer={() => lancer({ taille_min: "", taille_max: "" })}
        />
        <Plage
          nom="Poids"
          unite="kg"
          cleMin="poids_min"
          cleMax="poids_max"
          v={v}
          applique={!!(valeurs.poids_min || valeurs.poids_max)}
          taper={taper}
          effacer={() => lancer({ poids_min: "", poids_max: "" })}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {menus.map((m) => (
          <SelectMenu
            key={m.param}
            aria-label={m.label}
            value={v[m.param] ?? ""}
            onChange={(e) => lancer({ [m.param]: e.target.value })}
            className={cn(pastille, "max-w-[18rem]", valeurs[m.param] ? allumee : eteinte)}
          >
            {m.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </SelectMenu>
        ))}
        <button
          type="button"
          onClick={() => setPlusOuvert((o) => !o)}
          aria-expanded={plusOuvert}
          className={cn(pastille, plusActifs > 0 ? allumee : eteinte)}
        >
          {plusOuvert ? "－" : "＋"} Plus de critères{plusActifs > 0 ? ` (${plusActifs})` : ""}
        </button>
        <span className="flex-1" />
        {enCours && (
          <span className="text-sm font-medium text-text" role="status">
            Recherche en cours…
          </span>
        )}
        {total > 0 && (
          <Link href={reinitHref} className={cn(pastille, eteinte, "flex items-center gap-1.5")}>
            <X size={14} aria-hidden /> Tout effacer ({total})
          </Link>
        )}
      </div>

      {plusOuvert && (
        <div className="flex flex-col gap-3 rounded-xl border border-border-strong bg-ink-raised p-3">
          <p className="text-sm text-text">
            Mensurations en « de … à … » : remplis un seul côté pour « au moins » ou « au plus ». Puis Entrée ou « Rechercher ».
          </p>
          <div className="grid grid-cols-2 gap-x-3 gap-y-2.5 md:grid-cols-4 xl:grid-cols-5">
            <label className="flex flex-col gap-1 text-xs font-bold text-text">
              Code postal
              <input name="code_postal" inputMode="numeric" placeholder="75011" value={v.code_postal ?? ""} onChange={taper("code_postal")} className={champPlus} />
            </label>
            {plages.map((p) => (
              <div key={p.key} role="group" aria-label={p.label} className="flex flex-col gap-1 text-xs font-bold text-text">
                {p.label}
                <div className="flex items-center gap-1">
                  <input type="number" min={0} step="any" name={`${p.key}_min`} aria-label={`${p.label} minimum`} placeholder="de" value={v[`${p.key}_min`] ?? ""} onChange={taper(`${p.key}_min`)} className={champPlus} />
                  <span className="font-normal">à</span>
                  <input type="number" min={0} step="any" name={`${p.key}_max`} aria-label={`${p.label} maximum`} placeholder="à" value={v[`${p.key}_max`] ?? ""} onChange={taper(`${p.key}_max`)} className={champPlus} />
                </div>
              </div>
            ))}
            {textes.map((t) => (
              <label key={t.key} className="flex flex-col gap-1 text-xs font-bold text-text">
                {t.label}
                <input name={t.key} placeholder="Ex. M, 40…" value={v[t.key] ?? ""} onChange={taper(t.key)} className={champPlus} />
              </label>
            ))}
          </div>
        </div>
      )}
    </form>
  );
}

// « Âge de … à … ans » : deux petits champs dans une pastille ; Entrée lance la recherche, la croix retire le critère.
function Plage({
  nom,
  unite,
  cleMin,
  cleMax,
  v,
  applique,
  taper,
  effacer,
}: {
  nom: string;
  unite: string;
  cleMin: string;
  cleMax: string;
  v: Record<string, string>;
  applique: boolean;
  taper: (cle: string) => (e: { target: { value: string } }) => void;
  effacer: () => void;
}) {
  return (
    <div role="group" aria-label={nom} className={cn(pastille, "flex items-center gap-1.5 py-1", applique ? allumee : eteinte)}>
      <span>{nom} de</span>
      <input type="number" inputMode="numeric" min={0} name={cleMin} aria-label={`${nom} minimum`} placeholder="…" value={v[cleMin] ?? ""} onChange={taper(cleMin)} className={petitChamp} />
      <span>à</span>
      <input type="number" inputMode="numeric" min={0} name={cleMax} aria-label={`${nom} maximum`} placeholder="…" value={v[cleMax] ?? ""} onChange={taper(cleMax)} className={petitChamp} />
      <span>{unite}</span>
      {applique && (
        <button type="button" onClick={effacer} aria-label={`Retirer le critère ${nom.toLowerCase()}`} className="-mr-1 rounded-full p-0.5 hover:bg-ink/25">
          <X size={14} aria-hidden />
        </button>
      )}
    </div>
  );
}
