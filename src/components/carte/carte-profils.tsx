"use client";

import { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import "leaflet.markercluster/dist/MarkerCluster.css";

export type PointCarte = {
  id: string;
  lat: number;
  lng: number;
  // Texte du repère (nom) et ligne en dessous (ville…).
  titre: string;
  detail?: string;
  // Lien vers la fiche, affiché dans la bulle.
  href?: string;
  // Repère particulier (covoiturage) : les conducteur·rices ressortent en jaune avec une voiture.
  conducteur?: boolean;
  // Trop loin du décor (candidatures) : bordure rouge.
  alerte?: boolean;
  // Portrait affiché dans le repère (à défaut, les initiales).
  photoUrl?: string | null;
};

function initiales(titre: string): string {
  return titre
    .split(/\s+/)
    .map((m) => m.charAt(0))
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

// Échappe un texte pour l'insérer dans du HTML de repère.
function echapper(t: string): string {
  return t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
}

// Repère fixe ; avec un rayon, un cercle de ce rayon (en km) est tracé autour.
export type PointFixe = { lat: number; lng: number; titre: string; rayonKm?: number };

// Carte OpenStreetMap (fond libre, sans clé) avec regroupement des repères proches, façon Airbnb : cliquer un repère
// ouvre une bulle avec un bouton Sélectionner ; les groupes se dépliquent en zoomant. Les repères cochés sont en
// couleur pleine. Le fond de carte ne reçoit que la zone affichée, jamais les données des profils.
export function CarteProfils({
  points,
  selection,
  onToggle,
  onZoneChange,
  centrer,
  pointFixe,
  className,
}: {
  points: PointCarte[];
  selection: Set<string>;
  onToggle: (id: string) => void;
  // Appelé quand la zone visible change : ids des repères dans la zone (pour « Sélectionner la zone »).
  onZoneChange?: (idsVisibles: string[]) => void;
  // Profil à montrer sur la carte (clic sur « Voir sur la carte » dans la liste).
  centrer?: { id: string; n: number } | null;
  // Repère fixe (le décor, le lieu de tournage…).
  pointFixe?: PointFixe | null;
  className?: string;
}) {
  const conteneur = useRef<HTMLDivElement>(null);
  // Passe à 1 quand la carte est créée : relance le dessin des repères.
  const [prete, setPrete] = useState(0);
  // Tout ce qui vit dans Leaflet (importé à la demande : il touche à window).
  const etat = useRef<{
    L: typeof import("leaflet");
    carte: import("leaflet").Map;
    groupe: import("leaflet").MarkerClusterGroup;
    fixe: import("leaflet").Marker | null;
    cercle: import("leaflet").Circle | null;
    cadre: string;
    // Repères dessinés, par id (pour ne redessiner que ceux dont l'état change) et sélection déjà dessinée.
    reperes: Map<string, { marqueur: import("leaflet").Marker; point: PointCarte }>;
    dessine: Set<string>;
  } | null>(null);
  // Les rappels les plus récents, lus par les écouteurs Leaflet sans recréer la carte.
  const rappels = useRef({ onToggle, onZoneChange, points, selection });
  useEffect(() => {
    rappels.current = { onToggle, onZoneChange, points, selection };
  });

  // Création de la carte, une seule fois.
  useEffect(() => {
    let annule = false;
    let nettoyer = () => {};
    (async () => {
      const mod = await import("leaflet");
      const L = (mod.default ?? mod) as typeof import("leaflet");
      // Le plugin de regroupement s'accroche à window.L.
      (window as unknown as { L: unknown }).L = L;
      await import("leaflet.markercluster");
      if (annule || !conteneur.current) return;
      const carte = L.map(conteneur.current, { zoomControl: true, scrollWheelZoom: true }).setView([46.6, 2.5], 5);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 18,
        attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>',
      }).addTo(carte);
      const groupe = L.markerClusterGroup({
        showCoverageOnHover: false,
        maxClusterRadius: 45,
        iconCreateFunction: (c) => {
          const n = c.getChildCount();
          return L.divIcon({
            html: `<div style="display:flex;align-items:center;justify-content:center;width:38px;height:38px;border-radius:9999px;background:#1a1a1a;color:#fff;border:3px solid #ff6b57;font-weight:700;font-size:13px">${n}</div>`,
            className: "",
            iconSize: [38, 38],
          });
        },
      });
      carte.addLayer(groupe);
      etat.current = { L, carte, groupe, fixe: null, cercle: null, cadre: "", reperes: new Map(), dessine: new Set() };
      const signalerZone = () => {
        const { onZoneChange: cb, points: pts } = rappels.current;
        if (!cb) return;
        const b = carte.getBounds();
        cb(pts.filter((p) => b.contains([p.lat, p.lng])).map((p) => p.id));
      };
      carte.on("moveend zoomend", signalerZone);
      // Les bulles ont un bouton « Sélectionner » : délégation d'événement sur le conteneur de la carte.
      const surClic = (e: Event) => {
        const cible = (e.target as HTMLElement).closest<HTMLElement>("[data-carte-toggle]");
        if (cible?.dataset.carteToggle) {
          rappels.current.onToggle(cible.dataset.carteToggle);
          carte.closePopup();
        }
      };
      conteneur.current.addEventListener("click", surClic);
      const el = conteneur.current;
      // Mise en page encore en cours à l'ouverture : recalculer la taille une fois posée.
      const t = setTimeout(() => carte.invalidateSize(), 100);
      setPrete(1);
      nettoyer = () => {
        clearTimeout(t);
        el.removeEventListener("click", surClic);
        carte.remove();
        etat.current = null;
      };
    })();
    return () => {
      annule = true;
      nettoyer();
    };
  }, []);

  // Icône d'un repère = le portrait en rond (ou les initiales), cerné de la couleur de son état : coché = plein coral,
  // conducteur·rice = jaune avec une voiture, hors rayon = rouge.
  function icone(L: typeof import("leaflet"), p: PointCarte, coche: boolean) {
    const bord = coche ? "#ff6b57" : p.conducteur ? "#ffd23f" : p.alerte ? "#c62828" : "#ffffff";
    const fond = p.photoUrl ? `background:#ddd url('${p.photoUrl.replace(/'/g, "%27")}') center/cover no-repeat` : `background:${coche ? "#ff6b57" : "#4b4b4b"}`;
    const coin = coche ? `<span style="position:absolute;right:-4px;top:-4px;width:16px;height:16px;border-radius:9999px;background:#ff6b57;color:#1a1a1a;font-size:11px;font-weight:700;line-height:16px;text-align:center;border:2px solid #1a1a1a">✓</span>` : p.conducteur ? `<span style="position:absolute;right:-6px;bottom:-4px;font-size:14px">🚗</span>` : "";
    return L.divIcon({
      html: `<div style="position:relative;width:42px;height:42px"><div style="width:42px;height:42px;border-radius:9999px;${fond};border:3px solid ${bord};box-shadow:0 1px 5px rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:13px">${p.photoUrl ? "" : echapper(initiales(p.titre))}</div>${coin}</div>`,
      className: "",
      iconSize: [42, 42],
    });
  }

  // Bulle d'un repère, construite à l'ouverture (jamais pour les 1200 d'un coup) avec l'état de sélection du moment.
  function bulleDe(p: PointCarte): HTMLElement {
    const coche = rappels.current.selection.has(p.id);
    const bulle = document.createElement("div");
    bulle.style.cssText = "display:flex;flex-direction:column;gap:6px;min-width:150px;color:#111";
    if (p.photoUrl) {
      const photo = document.createElement("img");
      photo.src = p.photoUrl;
      photo.alt = "";
      photo.loading = "lazy";
      photo.style.cssText = "width:96px;height:96px;object-fit:cover;border-radius:12px;align-self:center";
      bulle.appendChild(photo);
    }
    const nom = document.createElement(p.href ? "a" : "strong");
    nom.textContent = p.titre;
    if (p.href) {
      (nom as HTMLAnchorElement).href = p.href;
      (nom as HTMLAnchorElement).target = "_blank";
      (nom as HTMLAnchorElement).rel = "noreferrer";
    }
    nom.style.cssText = "font-weight:600;text-decoration:underline";
    bulle.appendChild(nom);
    if (p.detail) {
      const d = document.createElement("span");
      d.textContent = p.detail;
      d.style.cssText = "font-size:12px;color:#555";
      bulle.appendChild(d);
    }
    const bouton = document.createElement("button");
    bouton.type = "button";
    bouton.dataset.carteToggle = p.id;
    bouton.textContent = coche ? "Retirer de la sélection" : "Sélectionner";
    bouton.style.cssText = `border-radius:9999px;padding:6px 12px;font-weight:600;font-size:13px;cursor:pointer;border:2px solid #111;background:${coche ? "#fff" : "#ff6b57"};color:#111`;
    bulle.appendChild(bouton);
    return bulle;
  }

  // Dessin des repères : seulement quand la liste change (les cases cochées sont traitées à part, repère par repère).
  useEffect(() => {
    const e = etat.current;
    if (!e) return;
    const { L, carte, groupe } = e;
    groupe.clearLayers();
    e.reperes = new Map();
    const marqueurs: import("leaflet").Marker[] = [];
    const selectionDuMoment = rappels.current.selection;
    for (const p of points) {
      const m = L.marker([p.lat, p.lng], { icon: icone(L, p, selectionDuMoment.has(p.id)), title: p.titre });
      m.bindPopup(() => bulleDe(p));
      e.reperes.set(p.id, { marqueur: m, point: p });
      marqueurs.push(m);
    }
    e.dessine = new Set(selectionDuMoment);
    groupe.addLayers(marqueurs);
    // Cadrage sur l'ensemble des repères quand la liste change (pas à chaque case cochée).
    const cadre = points.map((p) => p.id).join(",");
    if (cadre !== e.cadre) {
      e.cadre = cadre;
      if (points.length > 0) carte.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng] as [number, number])), { padding: [30, 30], maxZoom: 13 });
    }
    // Liste des repères visibles dans la zone après le cadrage.
    const cb = rappels.current.onZoneChange;
    if (cb) {
      const b = carte.getBounds();
      cb(points.filter((p) => b.contains([p.lat, p.lng])).map((p) => p.id));
    }
  }, [points, prete]);

  // Sélection : on ne redessine que les repères cochés ou décochés depuis la dernière fois.
  useEffect(() => {
    const e = etat.current;
    if (!e) return;
    const changes = new Set<string>();
    for (const id of selection) if (!e.dessine.has(id)) changes.add(id);
    for (const id of e.dessine) if (!selection.has(id)) changes.add(id);
    for (const id of changes) {
      const r = e.reperes.get(id);
      if (r) r.marqueur.setIcon(icone(e.L, r.point, selection.has(id)));
    }
    e.dessine = new Set(selection);
  }, [selection, prete]);

  // Repère fixe (décor).
  useEffect(() => {
    const e = etat.current;
    if (!e) return;
    e.fixe?.remove();
    e.fixe = null;
    e.cercle?.remove();
    e.cercle = null;
    if (!pointFixe) return;
    if (pointFixe.rayonKm) {
      e.cercle = e.L.circle([pointFixe.lat, pointFixe.lng], {
        radius: pointFixe.rayonKm * 1000,
        color: "#1a1a1a",
        weight: 2,
        dashArray: "6 6",
        fillColor: "#ffd23f",
        fillOpacity: 0.08,
        interactive: false,
      }).addTo(e.carte);
    }
    const icone = e.L.divIcon({
      html: `<div style="width:22px;height:22px;border-radius:4px;transform:rotate(45deg);background:#1a1a1a;border:3px solid #ffd23f;box-shadow:0 1px 4px rgba(0,0,0,.5)"></div>`,
      className: "",
      iconSize: [22, 22],
    });
    e.fixe = e.L.marker([pointFixe.lat, pointFixe.lng], { icon: icone, title: pointFixe.titre, zIndexOffset: -1000 })
      .bindTooltip(pointFixe.titre)
      .addTo(e.carte);
  }, [pointFixe, prete]);

  // « Voir sur la carte » dans la liste : zoomer sur le repère.
  useEffect(() => {
    const e = etat.current;
    if (!e || !centrer) return;
    const p = rappels.current.points.find((x) => x.id === centrer.id);
    if (p) e.carte.setView([p.lat, p.lng], Math.max(e.carte.getZoom(), 14));
  }, [centrer]);

  // « isolate » : les calques de Leaflet (z-index jusqu'à 1000) restent dans leur bloc et passent derrière les fenêtres,
// menus et bandeaux de la page.
  return <div ref={conteneur} className={`${className ?? ""} isolate`} role="region" aria-label="Carte des profils" />;
}
