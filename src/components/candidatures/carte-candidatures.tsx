"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { localiserLot } from "@/lib/geo/actions";
import { distanceKm, formatKm } from "@/lib/geo/distance";
import { AvatarPortrait } from "@/components/carte/avatar-portrait";
import type { PointCarte, PointFixe } from "@/components/carte/carte-profils";

// Lignes de la liste affichées d'abord (« Afficher plus » pour la suite).
const PAR_PAGE = 60;

const CarteProfils = dynamic(() => import("@/components/carte/carte-profils").then((m) => m.CarteProfils), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center text-sm text-text-muted">Chargement de la carte…</div>,
});

export type LigneCarte = {
  // Id de la candidature (c'est lui qui est coché).
  id: string;
  figurantId: string;
  nom: string;
  // « 31 ans · Paris »
  meta: string;
  portraitUrl: string | null;
  // Position connue (null : adresse non reconnue ou à calculer).
  lat: number | null;
  lng: number | null;
  aLocaliser: boolean;
};

export type DecorCarte = { lat: number; lng: number; titre: string; rayonKm: number };

// Carte des candidat·es de l'onglet (annonces figurant·es / silhouettes) : on voit d'où viennent les gens, on coche sur
// la carte ou dans la liste (« Sélectionner la zone visible »), puis on range / étiquette / envoie en booking avec les
// boutons de la barre du dessus, comme dans les autres vues. Avec un ciblage par lieu, le décor et son rayon sont tracés
// et les personnes hors rayon sont en rouge.
export function CarteCandidatures({
  lignes,
  decor,
  selected,
  onToggle,
  onSelectMany,
  onOuvrir,
}: {
  lignes: LigneCarte[];
  decor: DecorCarte | null;
  selected: Set<string>;
  onToggle: (id: string) => void;
  onSelectMany: (ids: string[]) => void;
  onOuvrir: (id: string) => void;
}) {
  const [positions, setPositions] = useState<Map<string, { lat: number | null; lng: number | null }>>(new Map());
  const [progression, setProgression] = useState<{ fait: number; total: number } | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [zone, setZone] = useState<string[]>([]);
  const [centrer, setCentrer] = useState<{ id: string; n: number } | null>(null);

  const aFaire = useMemo(() => lignes.filter((l) => l.aLocaliser).map((l) => l.figurantId), [lignes]);

  useEffect(() => {
    if (aFaire.length === 0) return;
    let annule = false;
    (async () => {
      let restant = aFaire;
      setProgression({ fait: 0, total: aFaire.length });
      while (restant.length > 0 && !annule) {
        const res = await localiserLot(restant);
        if (annule) return;
        if (res.error) {
          setErreur(res.error);
          break;
        }
        setPositions((prev) => {
          const suivant = new Map(prev);
          for (const p of res.points) suivant.set(p.id, { lat: p.lat, lng: p.lng });
          return suivant;
        });
        // Les profils essayés à ce tour ne sont pas redemandés (un service en panne ne bloque pas les suivants).
        const essayes = new Set(res.essayes);
        const reste = restant.filter((id) => !essayes.has(id));
        if (reste.length === restant.length) break;
        restant = reste;
        setProgression({ fait: aFaire.length - restant.length, total: aFaire.length });
      }
      if (!annule) setProgression(null);
    })();
    return () => {
      annule = true;
    };
  }, [aFaire]);

  const avecPosition = useMemo(
    () =>
      lignes.map((l) => {
        const maj = positions.get(l.figurantId);
        const lat = maj ? maj.lat : l.aLocaliser ? null : l.lat;
        const lng = maj ? maj.lng : l.aLocaliser ? null : l.lng;
        const km = decor && lat != null && lng != null ? distanceKm(decor, { lat, lng }) : null;
        return { ...l, lat, lng, km, horsRayon: km != null && decor != null && km > decor.rayonKm };
      }),
    [lignes, positions, decor]
  );
  const points: PointCarte[] = useMemo(
    () =>
      avecPosition
        .filter((l) => l.lat != null && l.lng != null)
        .map((l) => ({
          id: l.id,
          lat: l.lat as number,
          lng: l.lng as number,
          titre: l.nom,
          detail: [l.meta, l.km != null ? `${formatKm(l.km)} du décor` : null].filter(Boolean).join(" · "),
          alerte: l.horsRayon,
          photoUrl: l.portraitUrl,
        })),
    [avecPosition]
  );
  const positionnes = useMemo(() => new Set(points.map((p) => p.id)), [points]);
  const sansPosition = lignes.length - points.length;
  const horsRayon = avecPosition.filter((l) => l.horsRayon).map((l) => l.id);
  // La liste n'affiche que les premières lignes (1200 lignes avec photos ralentissent la page) ; la carte, elle, montre tout le monde.
  const [affiches, setAffiches] = useState(PAR_PAGE);
  const liste = avecPosition.slice(0, affiches);
  const pointFixe: PointFixe | null = decor ? { lat: decor.lat, lng: decor.lng, titre: `Décor : ${decor.titre}`, rayonKm: decor.rayonKm } : null;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="secondary" onClick={() => onSelectMany(zone)} disabled={zone.length === 0}>
          Sélectionner la zone visible ({zone.length})
        </Button>
        {decor && (
          <Button type="button" variant="ghost" onClick={() => onSelectMany(horsRayon)} disabled={horsRayon.length === 0}>
            Cocher ceux hors du rayon ({horsRayon.length})
          </Button>
        )}
        <span className="text-xs text-text-muted">
          {points.length} sur la carte
          {sansPosition > 0 && !progression ? ` · ${sansPosition} sans adresse reconnue` : ""}
          {decor ? ` · rayon ${formatKm(decor.rayonKm)} autour de « ${decor.titre} » (rouge = plus loin)` : ""}
        </span>
      </div>
      {progression && (
        <p className="text-sm text-text-muted" role="status">
          Localisation des adresses… {progression.fait} / {progression.total}
        </p>
      )}
      {erreur && <p className="text-sm text-danger">{erreur}</p>}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <ul className="flex max-h-[70vh] flex-col gap-2 overflow-y-auto pr-1" aria-label="Candidat·es">
          {liste.map((l) => (
            <li
              key={l.id}
              className={cn(
                "flex items-center gap-3 rounded-xl border p-3 text-sm",
                selected.has(l.id) ? "border-coral bg-coral/10" : "border-border bg-ink-raised"
              )}
            >
              <input
                type="checkbox"
                aria-label={`Sélectionner ${l.nom}`}
                checked={selected.has(l.id)}
                onChange={() => onToggle(l.id)}
                className="h-4 w-4 shrink-0 rounded border-border accent-coral"
              />
              <AvatarPortrait url={l.portraitUrl} nom={l.nom} />
              <div className="min-w-0 flex-1">
                <button type="button" onClick={() => onOuvrir(l.id)} className="block max-w-full truncate text-left font-medium hover:text-coral">
                  {l.nom}
                </button>
                <div className="truncate text-xs text-text-muted">{l.meta}</div>
                {l.horsRayon && l.km != null && (
                  <span className="mt-0.5 inline-block rounded-full border border-danger/50 bg-danger/10 px-2 py-0.5 text-[11px] font-semibold text-danger">
                    ⚠ à {formatKm(l.km)} du décor
                  </span>
                )}
              </div>
              {positionnes.has(l.id) ? (
                <button
                  type="button"
                  onClick={() => setCentrer({ id: l.id, n: (centrer?.n ?? 0) + 1 })}
                  className="shrink-0 rounded-full border border-border-strong px-3 py-1 text-xs font-medium hover:border-coral hover:text-coral"
                >
                  📍 Voir
                </button>
              ) : (
                <span className="shrink-0 text-xs text-text-muted">Adresse inconnue</span>
              )}
            </li>
          ))}
          {avecPosition.length > liste.length && (
            <li className="flex flex-col items-center gap-1 py-2">
              <Button type="button" variant="secondary" onClick={() => setAffiches((n) => n + PAR_PAGE)}>
                Afficher {Math.min(PAR_PAGE, avecPosition.length - liste.length)} de plus ({avecPosition.length - liste.length} restants)
              </Button>
              <span className="text-xs text-text-muted">Tous les profils restent visibles sur la carte.</span>
            </li>
          )}
        </ul>
        <div className="h-[70vh] overflow-hidden rounded-xl border border-border-strong">
          <CarteProfils
            className="h-full w-full"
            points={points}
            selection={selected}
            onToggle={onToggle}
            onZoneChange={setZone}
            centrer={centrer}
            pointFixe={pointFixe}
          />
        </div>
      </div>
    </div>
  );
}
