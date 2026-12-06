"use client";

import { SelectMenu } from "@/components/ui/menu-choix";
import { nomComplet } from "@/lib/noms";
import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { localiserLieu, localiserLot } from "@/lib/geo/actions";
import { distanceKm, formatKm } from "@/lib/geo/distance";
import { suggererRapprochements, type PersonneCovoit, type Suggestion } from "@/lib/geo/rapprochement";
import { AvatarPortrait } from "@/components/carte/avatar-portrait";
import type { PointCarte, PointFixe } from "@/components/carte/carte-profils";
import type { CovoiturageRow } from "@/components/bookings/covoiturage-board";

const CarteProfils = dynamic(() => import("@/components/carte/carte-profils").then((m) => m.CarteProfils), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center text-sm text-text-muted">Chargement de la carte…</div>,
});

const ROLES: Record<string, string> = {
  conducteur: "Conducteur·rice",
  passager: "Passager·ère",
  ppm: "PPM",
  transport_commun: "Transport en commun",
};

// Carte des personnes d'une journée de tournage, pour organiser le covoiturage au voisinage : on voit qui habite près de
// qui, on coche (repère, liste ou « Sélectionner la zone visible ») puis « Affecter à… » met la sélection dans la voiture
// d'un·e conducteur·rice. La sélection est celle du trombinoscope (même case à cocher).
export function CarteCovoiturage({
  rows,
  lieu,
  selectedIds,
  onToggle,
  onSelectMany,
  conducteurs,
  pending,
  onAssign,
  onFormerVoiture,
}: {
  rows: CovoiturageRow[];
  lieu: string | null;
  selectedIds: Set<string>;
  onToggle: (figurantId: string) => void;
  onSelectMany: (figurantIds: string[]) => void;
  conducteurs: CovoiturageRow[];
  pending: boolean;
  onAssign: (figurantIds: string[], conducteurFigurantId: string) => void;
  onFormerVoiture: (conducteurFigurantId: string, passagerIds: string[]) => void;
}) {
  const [positions, setPositions] = useState<Map<string, { lat: number | null; lng: number | null }>>(new Map());
  const [progression, setProgression] = useState<{ fait: number; total: number } | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [zone, setZone] = useState<string[]>([]);
  const [centrer, setCentrer] = useState<{ id: string; n: number } | null>(null);
  const [lieuPoint, setLieuPoint] = useState<PointFixe | null>(null);
  const [conducteurChoisi, setConducteurChoisi] = useState("");
  const [rayonKm, setRayonKm] = useState(15);
  // Qui conduit dans un groupe proposé sans conducteur·rice évident·e (choix de l'utilisateur·rice, par groupe).
  const [conducteurGroupe, setConducteurGroupe] = useState<Record<string, string>>({});

  const aFaire = useMemo(() => rows.filter((r) => r.aLocaliser).map((r) => r.figurant_id), [rows]);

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

  // Repère fixe : le lieu de la journée, s'il est reconnu comme une adresse.
  useEffect(() => {
    if (!lieu) return;
    let annule = false;
    localiserLieu(lieu).then((p) => {
      if (!annule && p) setLieuPoint({ lat: p.lat, lng: p.lng, titre: `Lieu de la journée : ${lieu}` });
    });
    return () => {
      annule = true;
    };
  }, [lieu]);

  const lignes = useMemo(
    () =>
      rows
        .filter((r) => r.figurants)
        .map((r) => {
          const maj = positions.get(r.figurant_id);
          const lat = maj ? maj.lat : r.aLocaliser ? null : (r.lat ?? null);
          const lng = maj ? maj.lng : r.aLocaliser ? null : (r.lng ?? null);
          return { r, lat, lng };
        }),
    [rows, positions]
  );

  const points: PointCarte[] = useMemo(
    () =>
      lignes
        .filter((l) => l.lat != null && l.lng != null)
        .map((l) => ({
          id: l.r.figurant_id,
          lat: l.lat as number,
          lng: l.lng as number,
          titre: nomComplet(l.r.figurants!),
          detail: [l.r.covoiturage_role ? ROLES[l.r.covoiturage_role] : "Sans covoiturage", l.r.figurants!.ville].filter(Boolean).join(" · "),
          conducteur: l.r.covoiturage_role === "conducteur",
          photoUrl: l.r.portraitUrl,
        })),
    [lignes]
  );
  const positionnes = useMemo(() => new Set(points.map((p) => p.id)), [points]);

  // Rapprochements proposés d'emblée : qui habite assez près de qui pour partager une voiture.
  const parId = useMemo(() => new Map(lignes.map((l) => [l.r.figurant_id, l])), [lignes]);
  const suggestions = useMemo<Suggestion[]>(() => {
    const personnes: PersonneCovoit[] = lignes.map((l) => ({
      id: l.r.figurant_id,
      point: l.lat != null && l.lng != null ? { lat: l.lat, lng: l.lng } : null,
      role: l.r.covoiturage_role,
      conducteurId: l.r.covoiturage_conducteur_id,
      places: l.r.covoiturage_places_disponibles,
      aVoiture: !!(l.r.figurants?.vehicule_voiture || l.r.figurants?.a_vehicule),
    }));
    return suggererRapprochements(personnes, rayonKm);
  }, [lignes, rayonKm]);
  const nom = (id: string) => (parId.get(id)?.r.figurants ? nomComplet(parId.get(id)!.r.figurants!) : "—");
  const conducteurDuGroupe = (sg: Extract<Suggestion, { type: "groupe" }>) => conducteurGroupe[sg.ids.join(",")] ?? sg.conducteurId ?? sg.ids[0];

  function appliquer(sg: Suggestion) {
    if (sg.type === "voiture") onAssign(sg.passagers.map((x) => x.id), sg.conducteurId);
    else {
      const c = conducteurDuGroupe(sg);
      onFormerVoiture(c, sg.ids);
    }
  }
  function toutAppliquer() {
    // Seulement ce qui est sûr : les voitures déjà là et les groupes dont quelqu'un a une voiture.
    for (const sg of suggestions) if (sg.type === "voiture" || sg.conducteurId) appliquer(sg);
  }
  const sures = suggestions.filter((sg) => sg.type === "voiture" || sg.conducteurId).length;
  const sansPosition = lignes.length - points.length;
  const ids = Array.from(selectedIds);
  const lieuVers = lieuPoint;

  function distanceAuLieu(l: { lat: number | null; lng: number | null }): string | null {
    if (!lieuVers || l.lat == null || l.lng == null) return null;
    return formatKm(distanceKm(lieuVers, { lat: l.lat, lng: l.lng }));
  }

  const nomConducteur = (c: CovoiturageRow) => (c.figurants ? nomComplet(c.figurants) : "—");

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2 rounded-xl border-2 border-turquoise/60 bg-turquoise/5 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-semibold">🤝 Rapprochements proposés</h3>
          <label className="flex items-center gap-1.5 text-xs text-text-muted">
            Distance max entre voisin·es
            <SelectMenu
              value={rayonKm}
              onChange={(e) => setRayonKm(Number(e.target.value))}
              className="rounded-lg border border-border-strong bg-ink px-2 py-1 text-xs text-text outline-none focus:border-coral"
            >
              {[5, 10, 15, 25, 40].map((k) => (
                <option key={k} value={k}>
                  {k} km
                </option>
              ))}
            </SelectMenu>
          </label>
          <span className="flex-1" />
          {sures > 1 && (
            <Button type="button" variant="secondary" disabled={pending} onClick={toutAppliquer}>
              Tout appliquer ({sures})
            </Button>
          )}
        </div>
        {progression ? (
          <p className="text-xs text-text-muted">Les propositions apparaissent au fil de la localisation des adresses…</p>
        ) : suggestions.length === 0 ? (
          <p className="text-xs text-text-muted">Rien à proposer : personne de non rangé n&apos;habite près d&apos;un·e autre ou d&apos;un·e conducteur·rice.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {suggestions.map((sg) => {
              const cle = sg.type === "voiture" ? `v-${sg.conducteurId}` : `g-${sg.ids.join(",")}`;
              const idsSg = sg.type === "voiture" ? sg.passagers.map((x) => x.id) : sg.ids;
              return (
                <li key={cle} className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-ink px-3 py-2 text-sm">
                  <span className="min-w-0 basis-full sm:basis-0 sm:flex-1">
                    {sg.type === "voiture" ? (
                      <>
                        <b>{sg.passagers.map((x) => `${nom(x.id)} (${formatKm(x.km)})`).join(", ")}</b> → voiture de <b>{nom(sg.conducteurId)}</b>
                      </>
                    ) : (
                      <>
                        <b>{sg.ids.map(nom).join(", ")}</b> habitent à moins de {Math.max(1, Math.round(sg.kmMax))} km les un·es des autres
                        {sg.conducteurId ? <> · {nom(sg.conducteurId)} a une voiture</> : <> · personne n&apos;a de voiture renseignée</>}
                      </>
                    )}
                  </span>
                  {sg.type === "groupe" && (
                    <SelectMenu
                      aria-label="Qui conduit"
                      value={conducteurDuGroupe(sg)}
                      onChange={(e) => setConducteurGroupe((prev) => ({ ...prev, [sg.ids.join(",")]: e.target.value }))}
                      className="rounded-lg border border-border-strong bg-ink px-2 py-1 text-xs outline-none focus:border-coral"
                    >
                      {sg.ids.map((id) => (
                        <option key={id} value={id}>
                          {nom(id)} conduit
                        </option>
                      ))}
                    </SelectMenu>
                  )}
                  <Button type="button" variant="ghost" onClick={() => onSelectMany(sg.type === "voiture" ? [sg.conducteurId, ...idsSg] : idsSg)}>
                    Cocher
                  </Button>
                  <Button type="button" disabled={pending} onClick={() => appliquer(sg)}>
                    Mettre ensemble
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <p className="text-xs text-text-muted">
        Repère jaune 🚗 = conducteur·rice ; repère rond = les autres ; losange noir = le lieu de la journée. Coche des personnes proches
        (ou « Sélectionner la zone visible » après avoir zoomé sur un secteur), puis choisis la voiture où les mettre.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="secondary" onClick={() => onSelectMany(zone)} disabled={zone.length === 0}>
          Sélectionner la zone visible ({zone.length})
        </Button>
        {selectedIds.size > 0 && (
          <>
            <SelectMenu
              aria-label="Conducteur·rice"
              value={conducteurChoisi}
              onChange={(e) => setConducteurChoisi(e.target.value)}
              className="rounded-lg border border-border-strong bg-ink px-3 py-2 text-sm outline-none focus:border-coral"
            >
              <option value="">Choisir un·e conducteur·rice…</option>
              {conducteurs.map((c) => (
                <option key={c.figurant_id} value={c.figurant_id}>
                  {nomConducteur(c)}
                  {c.covoiturage_lieu_depart ? ` · ${c.covoiturage_lieu_depart}` : ""}
                </option>
              ))}
            </SelectMenu>
            <Button
              type="button"
              disabled={!conducteurChoisi || pending}
              onClick={() => {
                onAssign(ids, conducteurChoisi);
                setConducteurChoisi("");
              }}
            >
              Affecter à cette voiture ({selectedIds.size})
            </Button>
          </>
        )}
      </div>
      {conducteurs.length === 0 && selectedIds.size > 0 && (
        <p className="text-xs text-text-muted">Aucun·e conducteur·rice pour l&apos;instant : utilise « Assigner à… › Chauffeur·se » ci-dessus pour en désigner.</p>
      )}
      {progression && (
        <p className="text-sm text-text-muted" role="status">
          Localisation des adresses… {progression.fait} / {progression.total}
        </p>
      )}
      {erreur && <p className="text-sm text-danger">{erreur}</p>}
      <p className="text-sm text-text-muted">
        {points.length} personne{points.length > 1 ? "s" : ""} sur la carte
        {sansPosition > 0 && !progression && ` · ${sansPosition} sans adresse reconnue (non affiché${sansPosition > 1 ? "es" : "e"})`}.
      </p>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <ul className="flex max-h-[70vh] flex-col gap-2 overflow-y-auto pr-1" aria-label="Personnes de la journée">
          {lignes.map((l) => {
            const f = l.r.figurants!;
            const dist = distanceAuLieu(l);
            return (
              <li
                key={l.r.id}
                className={cn(
                  "flex items-center gap-3 rounded-xl border p-3 text-sm",
                  selectedIds.has(l.r.figurant_id) ? "border-coral bg-coral/10" : "border-border bg-ink-raised"
                )}
              >
                <input
                  type="checkbox"
                  aria-label={`Sélectionner ${nomComplet(f)}`}
                  checked={selectedIds.has(l.r.figurant_id)}
                  onChange={() => onToggle(l.r.figurant_id)}
                  className="h-4 w-4 shrink-0 rounded border-border accent-coral"
                />
                <AvatarPortrait url={l.r.portraitUrl} nom={nomComplet(f)} />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{nomComplet(f)}</div>
                  <div className="truncate text-xs text-text-muted">
                    {[l.r.covoiturage_role ? ROLES[l.r.covoiturage_role] : "Sans covoiturage", f.ville, dist ? `${dist} du lieu` : null]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                </div>
                {positionnes.has(l.r.figurant_id) ? (
                  <button
                    type="button"
                    onClick={() => setCentrer({ id: l.r.figurant_id, n: (centrer?.n ?? 0) + 1 })}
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
        </ul>
        <div className="h-[70vh] overflow-hidden rounded-xl border border-border-strong">
          <CarteProfils
            className="h-full w-full"
            points={points}
            selection={selectedIds}
            onToggle={onToggle}
            onZoneChange={setZone}
            centrer={centrer}
            pointFixe={lieuPoint}
          />
        </div>
      </div>
    </div>
  );
}
