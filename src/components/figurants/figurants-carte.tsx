"use client";

import { noterDepartPhoto } from "@/components/ui/effets";
import { AjouterContactsMac } from "@/components/contacts/ajouter-contacts-mac";
import { nomComplet } from "@/lib/noms";
import { useEffect, useMemo, useState } from "react";
import Link from "@/components/ui/lien";
import dynamic from "next/dynamic";
import { cn } from "@/lib/cn";
import { AddToJourneeBar } from "@/components/bookings/add-to-journee-bar";
import { AddToCastingBar } from "@/components/casting/add-to-casting-bar";
import { Button } from "@/components/ui/button";
import { Modale } from "@/components/ui/modale";
import { localiserLot } from "@/lib/geo/actions";
import type { PointCarte } from "@/components/carte/carte-profils";
import { AvatarPortrait } from "@/components/carte/avatar-portrait";

// Leaflet touche à window : la carte n'est chargée que dans le navigateur.
// Lignes de la liste affichées d'abord (« Afficher plus » pour la suite).
const PAR_PAGE = 60;

const CarteProfils = dynamic(() => import("@/components/carte/carte-profils").then((m) => m.CarteProfils), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center text-sm text-text-muted">Chargement de la carte…</div>,
});

export type ProfilCarte = {
  id: string;
  prenom: string;
  nom: string;
  ville: string | null;
  age: number | null;
  tailleCm: number | null;
  moins16?: string | null;
  poidsKg: number | null;
  portraitUrl: string | null;
  lat: number | null;
  lng: number | null;
  // Position à (re)calculer pour l'adresse actuelle.
  aLocaliser: boolean;
};

// Vue carte de la Base Profils, façon Airbnb : la liste à gauche, la carte à droite. Cocher dans la liste ou sur la
// carte, ou « Sélectionner la zone visible », puis envoyer en booking / ajouter au casting comme dans le trombinoscope.
export function FigurantsCarte({
  profils,
  projets,
  criteresActifs,
  ficheSuffixe = "",
}: {
  profils: ProfilCarte[];
  projets: { id: string; nom: string }[];
  criteresActifs: boolean;
  // Paramètres ajoutés aux liens vers une fiche (filtres de la liste, pour Précédent / Suivant).
  ficheSuffixe?: string;
}) {
  const [positions, setPositions] = useState<Map<string, { lat: number | null; lng: number | null }>>(new Map());
  const [localisation, setLocalisation] = useState<{ fait: number; total: number; erreur?: string } | null>(null);
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [zone, setZone] = useState<string[]>([]);
  const [centrer, setCentrer] = useState<{ id: string; n: number } | null>(null);
  const [outil, setOutil] = useState<{ type: "booking" | "casting"; ids: string[] } | null>(null);
  const [seulementZone, setSeulementZone] = useState(false);

  const aFaire = useMemo(() => profils.filter((p) => p.aLocaliser).map((p) => p.id), [profils]);

  // Calcul des positions manquantes, par lots : la carte se remplit au fur et à mesure.
  useEffect(() => {
    if (aFaire.length === 0) return;
    let annule = false;
    (async () => {
      let restant = aFaire;
      setLocalisation({ fait: 0, total: aFaire.length });
      while (restant.length > 0 && !annule) {
        const res = await localiserLot(restant);
        if (annule) return;
        if (res.error) {
          setLocalisation({ fait: aFaire.length - restant.length, total: aFaire.length, erreur: res.error });
          return;
        }
        setPositions((prev) => {
          const suivant = new Map(prev);
          for (const p of res.points) suivant.set(p.id, { lat: p.lat, lng: p.lng });
          return suivant;
        });
        // Les profils essayés à ce tour ne sont pas redemandés (un service en panne ne bloque pas les suivants).
        const essayes = new Set(res.essayes);
        const reste = restant.filter((id) => !essayes.has(id));
        // Plus aucun profil traité : on s'arrête plutôt que de boucler.
        if (reste.length === restant.length) break;
        restant = reste;
        setLocalisation({ fait: aFaire.length - restant.length, total: aFaire.length });
      }
      if (!annule) setLocalisation(null);
    })();
    return () => {
      annule = true;
    };
  }, [aFaire]);

  const avecPosition = useMemo(
    () =>
      profils.map((p) => {
        const maj = positions.get(p.id);
        return { ...p, lat: maj ? maj.lat : p.aLocaliser ? null : p.lat, lng: maj ? maj.lng : p.aLocaliser ? null : p.lng };
      }),
    [profils, positions]
  );
  const points: PointCarte[] = useMemo(
    () =>
      avecPosition
        .filter((p) => p.lat != null && p.lng != null)
        .map((p) => ({
          id: p.id,
          lat: p.lat as number,
          lng: p.lng as number,
          titre: nomComplet(p),
          detail: [p.age != null ? `${p.age} ans` : null, p.ville].filter(Boolean).join(" · "),
          href: `/figurants/${p.id}${ficheSuffixe}`,
          photoUrl: p.portraitUrl,
        })),
    [avecPosition, ficheSuffixe]
  );
  const idsPositionnes = useMemo(() => new Set(points.map((p) => p.id)), [points]);
  const sansPosition = avecPosition.filter((p) => !idsPositionnes.has(p.id) && !(localisation && p.aLocaliser && !positions.has(p.id)));
  const idsZone = useMemo(() => new Set(zone), [zone]);
  const listeComplete = seulementZone ? avecPosition.filter((p) => idsZone.has(p.id)) : avecPosition;
  // La liste n'affiche que les premières lignes (des milliers de lignes avec photos ralentissent la page) ; la carte, elle, montre tout le monde.
  const [affiches, setAffiches] = useState(PAR_PAGE);
  const liste = listeComplete.slice(0, affiches);

  function basculer(id: string) {
    setSelection((prev) => {
      const suivant = new Set(prev);
      if (suivant.has(id)) suivant.delete(id);
      else suivant.add(id);
      return suivant;
    });
  }

  function selectionnerZone() {
    setSelection((prev) => new Set([...prev, ...zone]));
  }

  const ids = Array.from(selection);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="secondary" onClick={selectionnerZone} disabled={zone.length === 0}>
          Sélectionner la zone visible ({zone.length})
        </Button>
        <Button type="button" variant="ghost" onClick={() => setSeulementZone((v) => !v)} className={cn(seulementZone && "border-coral text-coral")}>
          {seulementZone ? "Liste : zone visible" : "Liste : tous les profils"}
        </Button>
        {selection.size > 0 && (
          <>
            <Button type="button" variant="ghost" onClick={() => setSelection(new Set())}>
              Vider la sélection
            </Button>
            <Link
              href={`/figurants/fiches?ids=${ids.join(",")}`}
              className="rounded-full border border-border-strong px-4 py-2 text-sm font-medium hover:border-coral/60 hover:text-coral"
            >
              Fiches de renseignements ({selection.size})
            </Link>
            <Button type="button" variant="secondary" onClick={() => setOutil({ type: "booking", ids })}>
              📋 Envoyer en booking ({selection.size})
            </Button>
            <Button type="button" variant="secondary" onClick={() => setOutil({ type: "casting", ids })}>
              🎬 Ajouter au casting ({selection.size})
            </Button>
            <AjouterContactsMac libelle={`📇 Ajouter à mes contacts (${selection.size})`} demande={() => ({ type: "profils", figurantIds: ids })} />
          </>
        )}
      </div>

      {localisation && !localisation.erreur && (
        <p className="text-sm text-text-muted" role="status">
          Localisation des adresses… {localisation.fait} / {localisation.total}
        </p>
      )}
      {localisation?.erreur && <p className="text-sm text-danger">{localisation.erreur}</p>}
      <p className="text-sm text-text-muted">
        {points.length} profil{points.length > 1 ? "s" : ""} sur la carte
        {sansPosition.length > 0 && ` · ${sansPosition.length} sans adresse reconnue (non affiché${sansPosition.length > 1 ? "s" : ""} sur la carte)`}.
      </p>

      {outil && (
        <Modale
          titre={outil.type === "booking" ? "📋 Envoyer en booking" : "🎬 Ajouter au casting"}
          sousTitre={`${outil.ids.length} profil${outil.ids.length > 1 ? "s" : ""}`}
          onClose={() => setOutil(null)}
        >
          {outil.type === "booking" ? (
            <AddToJourneeBar figurantIds={outil.ids} projets={projets} onDone={() => setSelection(new Set())} />
          ) : (
            <AddToCastingBar figurantIds={outil.ids} projets={projets} onDone={() => setSelection(new Set())} />
          )}
        </Modale>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <ul className="flex max-h-[70vh] flex-col gap-2 overflow-y-auto pr-1 lg:order-1" aria-label="Profils">
          {liste.map((p) => {
            const positionne = idsPositionnes.has(p.id);
            return (
              <li
                key={p.id}
                data-envol={p.id}
                className={cn(
                  "flex items-center gap-3 rounded-xl border p-3 text-sm",
                  selection.has(p.id) ? "border-coral bg-coral/10" : "border-border bg-ink-raised"
                )}
              >
                <input
                  type="checkbox"
                  aria-label={`Sélectionner ${nomComplet(p)}`}
                  checked={selection.has(p.id)}
                  onChange={() => basculer(p.id)}
                  className="h-4 w-4 shrink-0 rounded border-border accent-coral"
                />
                <AvatarPortrait url={p.portraitUrl} nom={nomComplet(p)} />
                <div className="min-w-0 flex-1">
                  <Link href={`/figurants/${p.id}${ficheSuffixe}`} onClick={() => noterDepartPhoto(p.id)} className="block truncate font-medium hover:text-coral">
                    {nomComplet(p)}
                  </Link>
                  <div className="truncate text-xs text-text-muted">
                    {[p.age != null ? `${p.age} ans` : null, p.tailleCm ? `${p.tailleCm} cm` : null, p.poidsKg ? `${p.poidsKg} kg` : null, p.ville]
                      .filter(Boolean)
                      .join(" · ") || "—"}
                  </div>
                  {p.moins16 && <span className="mt-0.5 inline-block rounded-full border-2 border-text bg-ink px-2 text-[11px] font-bold text-text">⚠️ {p.moins16}</span>}
                </div>
                {positionne ? (
                  <button
                    type="button"
                    onClick={() => setCentrer({ id: p.id, n: (centrer?.n ?? 0) + 1 })}
                    className="shrink-0 rounded-full border border-border-strong px-3 py-1 text-xs font-medium hover:border-coral hover:text-coral"
                  >
                    📍 Voir
                  </button>
                ) : (
                  <span className="shrink-0 text-xs text-text-muted">Adresse inconnue</span>
                )}
              </li>
            );
          })}
          {listeComplete.length > liste.length && (
            <li className="flex flex-col items-center gap-1 py-2">
              <Button type="button" variant="secondary" onClick={() => setAffiches((n) => n + PAR_PAGE)}>
                Afficher {Math.min(PAR_PAGE, listeComplete.length - liste.length)} de plus ({listeComplete.length - liste.length} restants)
              </Button>
              <span className="text-xs text-text-muted">Tous les profils restent visibles sur la carte.</span>
            </li>
          )}
          {liste.length === 0 && (
            <li className="py-10 text-center text-text-muted">
              {seulementZone ? "Aucun profil dans la zone visible." : criteresActifs ? "Aucun profil ne correspond à ces critères." : "Aucun profil pour l'instant."}
            </li>
          )}
        </ul>
        <div className="h-[70vh] overflow-hidden rounded-xl border border-border-strong lg:order-2">
          <CarteProfils
            className="h-full w-full"
            points={points}
            selection={selection}
            onToggle={basculer}
            onZoneChange={setZone}
            centrer={centrer}
          />
        </div>
      </div>
    </div>
  );
}
