"use client";

import { SelectMenu } from "@/components/ui/menu-choix";
import { ResumeAvisReel } from "@/components/casting/avis-reel";
import type { CompteAvis } from "@/lib/casting/avis";
import type { Echeance } from "@/lib/casting/echeance-regles";
import { MenuDeroulant } from "@/components/ui/menu-deroulant";
import { useEffect, useMemo, useRef, useState, useTransition, type CSSProperties, type ReactNode } from "react";
import { useGlissement } from "@/components/ui/use-glissement";
import { BarreAccrochee } from "@/components/ui/barre-accrochee";
import { CompteurAnime } from "@/components/ui/compteur-anime";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useConfirmation } from "@/components/ui/confirmation";
import { NewCastingRoleCard } from "@/components/casting/new-casting-role-card";
import { creerOnglet, renommerOnglet, supprimerOnglet, rangerRoles } from "@/lib/casting/onglet-actions";
import { setCastingRolePosition, updateCastingRoleVisiblePartage, updateCastingRolesVisiblePartage } from "@/lib/casting/actions";
import { ouvrirRolesAuxAgents } from "@/lib/casting/agents-actions";
import { CASTING_MODE_LABELS, type CastingMode, type CategorieCachet } from "@/lib/casting/types";
import { useOuvertes } from "@/components/casting/selftapes-vues";
import { phraseARegarder } from "@/lib/casting/selftapes-vues-regles";
import { cn } from "@/lib/cn";
import { MEMOIRE_DUREE_MS } from "@/lib/memoire-sections";

// Où en est un rôle : de ce qui demande de l'action à ce qui est fini.
export type EtatRole = "a_traiter" | "sans_profil" | "en_attente" | "valide";

const ETATS: { value: EtatRole; label: string; badge: string }[] = [
  { value: "a_traiter", label: "À traiter", badge: "bg-yellow/15 text-yellow" },
  { value: "sans_profil", label: "Sans profil", badge: "bg-ink-raised-2 text-text-muted" },
  { value: "en_attente", label: "En attente de retour", badge: "bg-coral/15 text-coral" },
  { value: "valide", label: "Validé", badge: "bg-turquoise/15 text-turquoise" },
];

// Minuscules sans accents : « Leroy » trouve « LÉROY », « fatou » trouve « Fatou ».
function simplifier(t: string): string {
  return t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export type ItemRole = {
  id: string;
  nom: string;
  nbProfils: number;
  etat: EtatRole;
  ongletId: string | null;
  // Numéro d'ordre du rôle dans sa catégorie (celui qu'on peut changer).
  position: number;
  // Mode du rôle (selftape ou présentiel) et visibilité sur le lien réal.
  mode: CastingMode;
  visible: boolean;
  // Ouvert aux agents (visible sur leurs liens).
  ouvertAgents: boolean;
  // Nom du PDF du calibrage (null = aucun), pour le chargement de PDF en masse.
  pdfFilename: string | null;
  // Premiers profils de la carte repliée : portrait (photo de la carte, sinon initiales) — 21/12/2026, Loïc : « qu'on
  // voit les visages des profils à l'intérieur ». Un clic sur un portrait emmène à ce profil (30/12/2026).
  visages: { figurantId: string; nom: string; initiales: string; photo: string | null }[];
  // Profils à traiter (ont envoyé) et validés : les chiffres de la carte repliée.
  compte: { aTraiter: number; valides: number };
  // Date limite d'envoi et selftapes manquantes (30/12/2026) : « Selftapes avant le 14/01 : il en manque 5 ».
  echeance: Echeance | null;
  // Selftapes que la personne connectée n'a pas encore ouvertes (31/12/2026), avec leur date d'envoi.
  aRegarder: { entryId: string; envoiDu: string }[];
  // Avis du réal reçus sur les profils du rôle (27/12/2026) : visibles sans ouvrir la carte.
  avisReel: CompteAvis;
  // « Prénom NOM » de tous les profils du rôle : la recherche les trouve aussi (10/12/2026).
  nomsProfils: string[];
  // Les mêmes avec l'id du profil : « aller à la fiche » depuis la recherche ou une notification.
  profils: { figurantId: string; nom: string }[];
  // Carte complète du rôle (profils, vidéos, invitation…), affichée au clic.
  carte: ReactNode;
};

type Onglet = { id: string; nom: string };
// « all » = tous les rôles, « none » = rôles sans onglet, sinon l'id d'un onglet.
type Vue = "all" | "none" | string;

type EtatEcran = {
  t: number;
  vue: Vue;
  filtre: EtatRole | null;
  recherche: string;
  parAction: boolean;
  modeFiltre: CastingMode | null;
  visFiltre: boolean | null;
  ouverts: string[];
};

const boutonClair =
  "rounded-full border-2 border-border-strong px-4 py-1.5 text-sm font-semibold hover:border-text disabled:opacity-40";

// Page Casting : des onglets créés par la cheffe, et dans chacun une grille de
// cartes (une par rôle). Un clic sur une carte la déploie sur place, sur toute la
// largeur : les cartes suivantes passent en dessous.
export function CastingRolesListe({
  projetId,
  categorie,
  onglets,
  items,
  profilCible = null,
}: {
  projetId: string;
  categorie: CategorieCachet;
  onglets: Onglet[];
  items: ItemRole[];
  // ?profil=… : ouvrir son rôle et descendre jusqu'à sa carte à l'arrivée.
  profilCible?: { roleId: string; figurantId: string } | null;
}) {
  const [pending, startTransition] = useTransition();
  const { confirmer, fenetre } = useConfirmation();
  const [vue, setVue] = useState<Vue>("all");
  const [filtre, setFiltre] = useState<EtatRole | null>(null);
  const [recherche, setRecherche] = useState("");
  const [parAction, setParAction] = useState(false);
  const [modeFiltre, setModeFiltre] = useState<CastingMode | null>(null);
  const [visFiltre, setVisFiltre] = useState<boolean | null>(null);
  // Visibilités changées à l'écran, affichées tout de suite avant le retour du serveur.
  const [visibilites, setVisibilites] = useState<Record<string, boolean>>({});
  const [agentsOuverts, setAgentsOuverts] = useState<Record<string, boolean>>({});
  const [ouverts, setOuverts] = useState<Set<string>>(new Set());
  // Rôle qu'on vient d'ouvrir : l'écran défile pour le caler en haut, une seule fois.
  const aDefiler = useRef<string | null>(null);
  const [panneau, setPanneau] = useState<"nouveau" | "renommer" | null>(null);
  // Glisser un rôle vers un onglet : la carte tenue s'estompe, les onglets où la poser s'annoncent.
  const [tenu, setTenu] = useState<string | null>(null);
  const [survole, setSurvole] = useState<Vue | null>(null);
  const [nomSaisi, setNomSaisi] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  // Rangements faits à l'écran, affichés tout de suite avant le retour du serveur.
  const [rangements, setRangements] = useState<Record<string, string | null>>({});

  // Mémoire de l'écran : en quittant Casting pour une autre section puis en y revenant, on retrouve l'onglet,
  // les rôles ouverts et les filtres, par projet et par catégorie. Lue après l'affichage (jamais au rendu serveur).
  const cleEtat = `casting-etat:${projetId}:${categorie}`;
  const etatRestaure = useRef<string | null>(null);
  const idsRoles = items.map((it) => it.id).join(",");
  useEffect(() => {
    // Une seule lecture par projet et catégorie : un rôle ajouté plus tard ne refait pas revenir l'écran en arrière.
    if (etatRestaure.current === cleEtat) return;
    etatRestaure.current = cleEtat;
    try {
      const brut = window.localStorage.getItem(cleEtat);
      const s = brut ? (JSON.parse(brut) as EtatEcran) : null;
      if (s && Date.now() - s.t < MEMOIRE_DUREE_MS) {
        const ids = new Set(idsRoles.split(","));
        queueMicrotask(() => {
          if (typeof s.vue === "string") setVue(s.vue);
          setFiltre(ETATS.some((e) => e.value === s.filtre) ? s.filtre : null);
          setRecherche(typeof s.recherche === "string" ? s.recherche : "");
          setParAction(s.parAction === true);
          setModeFiltre(s.modeFiltre === "selftape" || s.modeFiltre === "presentiel" ? s.modeFiltre : null);
          setVisFiltre(typeof s.visFiltre === "boolean" ? s.visFiltre : null);
          if (Array.isArray(s.ouverts)) setOuverts(new Set(s.ouverts.filter((id) => ids.has(id))));
        });
      }
    } catch {
      // mémoire illisible : on repart de l'écran par défaut
    }
  }, [cleEtat, idsRoles]);
  useEffect(() => {
    if (etatRestaure.current !== cleEtat) return;
    try {
      const etat: EtatEcran = { t: Date.now(), vue, filtre, recherche, parAction, modeFiltre, visFiltre, ouverts: [...ouverts] };
      window.localStorage.setItem(cleEtat, JSON.stringify(etat));
    } catch {
      // stockage indisponible : pas de mémoire, l'écran marche comme avant
    }
  }, [cleEtat, vue, filtre, recherche, parAction, modeFiltre, visFiltre, ouverts]);

  const vueEffective: Vue = vue === "all" || vue === "none" || onglets.some((o) => o.id === vue) ? vue : "all";
  const ongletCourant = onglets.find((o) => o.id === vueEffective) ?? null;
  const ouvertAuxAgents = (it: ItemRole) => (it.id in agentsOuverts ? agentsOuverts[it.id] : it.ouvertAgents);
  const ouvertes = useOuvertes();
  const resteARegarder = (it: ItemRole) => it.aRegarder.filter((s) => ouvertes.get(s.entryId) !== s.envoiDu).length;
  const estVisible = (it: ItemRole) => (it.id in visibilites ? visibilites[it.id] : it.visible);
  const ongletDe = (it: ItemRole) => (it.id in rangements ? rangements[it.id] : it.ongletId);
  // Dans l'onglet « Le Migrant », inutile de répéter « Le Migrant · » devant chaque rôle importé.
  const nomAffiche = (it: ItemRole) =>
    ongletCourant && it.nom.startsWith(`${ongletCourant.nom} · `) ? it.nom.slice(ongletCourant.nom.length + 3) : it.nom;

  const dansVue = useMemo(
    () =>
      items.filter((it) => {
        const o = it.id in rangements ? rangements[it.id] : it.ongletId;
        return vueEffective === "all" ? true : vueEffective === "none" ? !o : o === vueEffective;
      }),
    [items, rangements, vueEffective]
  );

  const compteurs = useMemo(() => {
    const c: Record<EtatRole, number> = { a_traiter: 0, sans_profil: 0, en_attente: 0, valide: 0 };
    for (const it of dansVue) c[it.etat]++;
    return c;
  }, [dansVue]);

  // Profils dont le nom correspond à la recherche, par rôle (affichés sur la carte pour dire pourquoi elle est là).
  const profilsTrouves = useMemo(() => {
    const q = simplifier(recherche.trim());
    const m = new Map<string, string[]>();
    if (q.length < 2) return m;
    for (const it of items) {
      const noms = it.nomsProfils.filter((n) => simplifier(n).includes(q));
      if (noms.length > 0) m.set(it.id, noms);
    }
    return m;
  }, [items, recherche]);

  const visibles = useMemo(() => {
    const q = simplifier(recherche.trim());
    const filtres = dansVue.filter(
      (it) =>
        (!filtre || it.etat === filtre) &&
        (!modeFiltre || it.mode === modeFiltre) &&
        (visFiltre === null || (it.id in visibilites ? visibilites[it.id] : it.visible) === visFiltre) &&
        (!q || simplifier(it.nom).includes(q) || profilsTrouves.has(it.id))
    );
    if (!parAction) return filtres;
    const rang = new Map(ETATS.map((e, i) => [e.value, i]));
    return [...filtres].sort((a, b) => rang.get(a.etat)! - rang.get(b.etat)!);
  }, [dansVue, filtre, recherche, parAction, modeFiltre, visFiltre, visibilites, profilsTrouves]);

  const sansOnglet = items.filter((it) => !(it.id in rangements ? rangements[it.id] : it.ongletId)).length;
  const nbDans = (id: string) => items.filter((it) => (it.id in rangements ? rangements[it.id] : it.ongletId) === id).length;

  function ranger(roleIds: string[], ongletId: string | null) {
    setErreur(null);
    setRangements((prev) => ({ ...prev, ...Object.fromEntries(roleIds.map((id) => [id, ongletId])) }));
    startTransition(async () => {
      const res = await rangerRoles(projetId, roleIds, ongletId);
      if (res.error) setErreur(res.error);
    });
  }

  function changerVisible(roleId: string, visible: boolean) {
    setErreur(null);
    setVisibilites((prev) => ({ ...prev, [roleId]: visible }));
    startTransition(async () => {
      const res = await updateCastingRoleVisiblePartage(roleId, visible);
      if (res.error) setErreur(res.error);
    });
  }

  function changerAgents(roleId: string, ouvert: boolean) {
    setErreur(null);
    setAgentsOuverts((prev) => ({ ...prev, [roleId]: ouvert }));
    startTransition(async () => {
      const res = await ouvrirRolesAuxAgents(projetId, [roleId], ouvert);
      if (res.error) setErreur(res.error);
    });
  }

  // Ouvre (ou ferme) aux agents tous les rôles affichés.
  async function tousAgents(ouvert: boolean) {
    const ids = visibles.map((it) => it.id);
    if (ids.length === 0) return;
    if (
      !(await confirmer({
        titre: `${ouvert ? "Ouvrir" : "Fermer"} aux agents ${ids.length} rôle${ids.length > 1 ? "s" : ""} (ceux affichés ici) ?`,
        bouton: ouvert ? "Oui, ouvrir" : "Oui, fermer",
        reversible: true,
      }))
    )
      return;
    setErreur(null);
    setAgentsOuverts((prev) => ({ ...prev, ...Object.fromEntries(ids.map((id) => [id, ouvert])) }));
    startTransition(async () => {
      const res = await ouvrirRolesAuxAgents(projetId, ids, ouvert);
      if (res.error) setErreur(res.error);
    });
  }

  // Visibilité en masse : les rôles affichés (onglet, filtres et recherche compris).
  async function tousVisibles(visible: boolean, profils: boolean) {
    const ids = visibles.map((it) => it.id);
    if (ids.length === 0) return;
    const quoi = profils ? `les profils de ${ids.length} rôle${ids.length > 1 ? "s" : ""}` : `${ids.length} rôle${ids.length > 1 ? "s" : ""}`;
    if (
      !(await confirmer({
        titre: `Rendre ${visible ? "visibles" : "invisibles"} sur le lien réal ${quoi} (ceux affichés ici) ?`,
        bouton: visible ? "Oui, rendre visibles" : "Oui, rendre invisibles",
        reversible: true,
      }))
    )
      return;
    setErreur(null);
    if (!profils) setVisibilites((prev) => ({ ...prev, ...Object.fromEntries(ids.map((id) => [id, visible])) }));
    startTransition(async () => {
      const res = await updateCastingRolesVisiblePartage(projetId, ids, visible, profils);
      if (res.error) setErreur(res.error);
    });
  }

  function validerNom() {
    setErreur(null);
    startTransition(async () => {
      if (panneau === "nouveau") {
        const res = await creerOnglet(projetId, nomSaisi);
        if (res.error) return setErreur(res.error);
        if (res.id) setVue(res.id);
      } else if (panneau === "renommer" && ongletCourant) {
        const res = await renommerOnglet(ongletCourant.id, nomSaisi);
        if (res.error) return setErreur(res.error);
      }
      setPanneau(null);
    });
  }

  async function supprimer() {
    if (!ongletCourant) return;
    if (
      !(await confirmer({
        titre: `Supprimer l'onglet « ${ongletCourant.nom} » ?`,
        detail: "Ses rôles ne sont pas supprimés : ils passent dans « Sans onglet ».",
        efface: `efface-onglet-${ongletCourant.id}`,
      }))
    )
      return;
    startTransition(async () => {
      const res = await supprimerOnglet(ongletCourant.id);
      if (res.error) return setErreur(res.error);
      setVue("none");
    });
  }

  // Un onglet du classeur : mêmes onglets arrondis que la page Candidatures.
  const onglet = (id: Vue, label: ReactNode, n: number) => {
    const actif = vueEffective === id;
    return (
      <button
        key={id}
        id={`efface-onglet-${id}`}
        type="button"
        aria-pressed={actif}
        onClick={() => {
          setVue(id);
          setPanneau(null);
          setOuverts(new Set());
        }}
        onDragOver={(e) => {
          if (id === "all") return;
          e.preventDefault();
          if (survole !== id) setSurvole(id);
        }}
        onDragLeave={() => setSurvole((s) => (s === id ? null : s))}
        onDrop={(e) => {
          if (id === "all") return;
          e.preventDefault();
          setTenu(null);
          setSurvole(null);
          const roleId = e.dataTransfer.getData("text/plain");
          if (roleId) ranger([roleId], id === "none" ? null : id);
        }}
        className={cn(
          "-mb-0.5 flex items-center gap-1.5 rounded-t-xl border-2 px-3.5 py-2 text-sm font-medium transition-colors",
          tenu && id !== "all" && "cible-depot",
          tenu && survole === id && "cible-depot-dessus",
          actif
            ? "border-border border-b-ink bg-ink text-text"
            : "border-transparent text-text-muted hover:bg-ink-raised hover:text-text"
        )}
      >
        {label}
        <span className={cn("rounded-full px-1.5 py-0.5 text-[11px] tabular-nums", actif ? "bg-coral/15 text-coral" : "bg-ink-raised-2")}>
          <CompteurAnime n={n} />
        </span>
      </button>
    );
  };

  function changerNumero(roleId: string, valeur: string, actuel: number) {
    const n = Math.trunc(Number(valeur));
    if (!Number.isFinite(n) || n < 1 || n === actuel) return;
    setErreur(null);
    startTransition(async () => {
      const res = await setCastingRolePosition(roleId, n);
      if (res.error) setErreur(res.error);
    });
  }

  // Après un repli, la carte du rôle revient à l'écran : on a pu replier depuis le bas d'une liste de 50 profils, et
  // sans ça on se retrouvait au milieu des rôles suivants.
  const aRetrouver = useRef<string | null>(null);
  function basculer(id: string) {
    if (!ouverts.has(id)) aDefiler.current = id;
    else aRetrouver.current = id;
    setOuverts((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  // « Tout replier » : tous les rôles ouverts d'un coup, et on revient au premier d'entre eux.
  function toutReplier() {
    aRetrouver.current = visibles.find((it) => ouverts.has(it.id))?.id ?? null;
    setOuverts(new Set());
  }

  useEffect(() => {
    const id = aDefiler.current;
    if (id) {
      aDefiler.current = null;
      document.getElementById(`role-ouvert-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    const replie = aRetrouver.current;
    if (!replie) return;
    aRetrouver.current = null;
    // Sans animation : la page vient de perdre toute la hauteur du rôle, un défilement animé traverserait le vide.
    document.getElementById(`role-carte-${replie}`)?.scrollIntoView({ block: "center" });
  }, [ouverts]);

  // « Aller à la fiche » : ouvre le rôle, descend jusqu'à la carte de la personne et l'entoure un instant.
  const aCibler = useRef<string | null>(null);
  function allerAuProfil(roleId: string, figurantId: string) {
    aCibler.current = `profil-${roleId}-${figurantId}`;
    setVue("all");
    setFiltre(null);
    setModeFiltre(null);
    setVisFiltre(null);
    setOuverts((prev) => (prev.has(roleId) ? new Set(prev) : new Set([...prev, roleId])));
  }
  useEffect(() => {
    const ancre = aCibler.current;
    if (!ancre) return;
    let essais = 0;
    const chercher = () => {
      const el = document.getElementById(ancre);
      if (!el) {
        if (++essais < 20) setTimeout(chercher, 100);
        return;
      }
      aCibler.current = null;
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.classList.add("ring-4", "ring-coral");
      setTimeout(() => el.classList.remove("ring-4", "ring-coral"), 2500);
      // En arrivant d'une autre page (clic dans la cloche), le changement de page remonte tout en haut et coupe le
      // défilement : la carte s'entourait mais restait hors de l'écran (27/12/2026). On vérifie, et on y retourne.
      // « Bien en vue » = le haut de la carte sous la barre collée du rôle et au-dessus du bas de l'écran : un rôle qui
      // se déplie fait bouger la page pendant le défilement, et la carte pouvait finir à moitié cachée (30/12/2026).
      let retours = 0;
      const verifier = () => {
        const { top } = el.getBoundingClientRect();
        if (top >= 80 && top < window.innerHeight - 80) return;
        el.scrollIntoView({ behavior: "auto", block: "center" });
        if (++retours < 4) setTimeout(verifier, 400);
      };
      setTimeout(verifier, 700);
    };
    chercher();
  }, [ouverts]);
  // Arrivée par une notification : une seule fois, après la mémoire de l'écran.
  // On retient QUI a été ciblé, pas seulement « c'est fait » : une deuxième notification cliquée alors qu'on est déjà
  // dans le Casting mène bien à l'autre personne (avant, rien ne bougeait). Un enregistrement qui fait relire la
  // page ne redéclenche rien, la cible étant la même.
  const cibleFaite = useRef<string | null>(null);
  const cleCible = profilCible ? `${profilCible.roleId}:${profilCible.figurantId}` : null;
  useEffect(() => {
    if (!profilCible || !cleCible || cibleFaite.current === cleCible) return;
    cibleFaite.current = cleCible;
    const { roleId, figurantId } = profilCible;
    setTimeout(() => {
      setRecherche("");
      allerAuProfil(roleId, figurantId);
    }, 0);
  }, [profilCible, cleCible]);

  // Recherche d'un nom : la liste des personnes trouvées, chacune mène droit à sa carte.
  const personnesTrouvees = useMemo(() => {
    const q = simplifier(recherche.trim());
    if (q.length < 2) return [];
    const res: { roleId: string; roleNom: string; figurantId: string; nom: string }[] = [];
    for (const it of items) for (const p of it.profils) if (simplifier(p.nom).includes(q)) res.push({ roleId: it.id, roleNom: it.nom, ...p });
    return res.sort((a, b) => a.nom.localeCompare(b.nom, "fr") || a.roleNom.localeCompare(b.roleNom, "fr"));
  }, [items, recherche]);

  // Numéro d'ordre changé : les cartes glissent jusqu'à leur nouvelle place.
  const grille = useRef<HTMLDivElement>(null);
  useGlissement(grille, visibles.map((it) => it.id));

  // Le rôle déployé : il prend la place de sa carte, sur toute la largeur.
  const blocOuvert = (it: ItemRole) => (
    <div
      key={it.id}
      id={`role-ouvert-${it.id}`}
      data-glisse={it.id}
      className="role-deplie col-span-full flex scroll-mt-4 flex-col gap-3 rounded-2xl border-2 border-coral/60 bg-ink p-3"
    >
      {/* Barre du rôle déplié : elle reste collée en haut de l'écran tant qu'on est dans ce rôle (13/12/2026, demande
          de Loïc : « fixer le haut quand c'est déplié pour qu'on puisse rapidement replier »). Elle dit quel rôle on
          regarde et porte le repli, sans remonter. */}
      <BarreAccrochee className="barre-role-ouvert sticky top-0 z-20 -mx-3 -mt-3 flex flex-wrap items-center gap-2 rounded-t-2xl border-b-2 border-border-strong bg-ink px-3 py-2">
        <button type="button" className={boutonClair} onClick={() => basculer(it.id)}>
          ▲ Replier
        </button>
        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-text" title={nomAffiche(it)}>
          🎭 {nomAffiche(it)}
          <span className="font-medium text-text-muted"> · {it.nbProfils > 0 ? `${it.nbProfils} profil${it.nbProfils > 1 ? "s" : ""}` : "aucun profil"}</span>
        </span>
        {ouverts.size > 1 && (
          <button type="button" className={boutonClair} onClick={toutReplier}>
            ▲ Tout replier ({ouverts.size})
          </button>
        )}
      </BarreAccrochee>
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex-1" />
        <label className="flex items-center gap-2 text-sm">
          Ranger dans
          <SelectMenu
            value={ongletDe(it) ?? ""}
            onChange={(e) => ranger([it.id], e.target.value || null)}
            className="rounded-lg border border-border bg-ink px-3 py-1.5 text-sm outline-none focus:border-coral"
          >
            <option value="">Aucun onglet</option>
            {onglets.map((o) => (
              <option key={o.id} value={o.id}>
                {o.nom}
              </option>
            ))}
          </SelectMenu>
        </label>
      </div>
      {it.carte}
    </div>
  );

  // ----- Vue grille : onglets + cartes -----
  return (
    <div className="flex flex-col gap-4">
      {fenetre}
      <nav aria-label="Onglets du casting" className="flex flex-wrap items-end gap-1 border-b-2 border-border">
        {onglets.length > 0 && sansOnglet > 0 && onglet("none", "📥 Sans onglet", sansOnglet)}
        {onglets.map((o) => onglet(o.id, `🗂️ ${o.nom}`, nbDans(o.id)))}
        {onglet("all", "👥 Tous", items.length)}
        {panneau === "nouveau" ? (
          <div className="flex items-center gap-1.5 px-1 py-1">
            <input
              autoFocus
              value={nomSaisi}
              onChange={(e) => setNomSaisi(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") validerNom();
                if (e.key === "Escape") setPanneau(null);
              }}
              placeholder="Ex. Épisode 4"
              aria-label="Nom du nouvel onglet"
              className="w-36 rounded-lg border border-border-strong bg-ink px-2 py-1 text-xs outline-none focus:border-coral"
            />
            <button
              type="button"
              onClick={validerNom}
              disabled={pending || !nomSaisi.trim()}
              className="rounded-full bg-coral px-2.5 py-1 text-xs font-semibold text-ink disabled:opacity-40"
            >
              Créer
            </button>
            <Button variant="ghost" taille="petit" type="button" onClick={() => setPanneau(null)}>
              Annuler
            </Button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setPanneau("nouveau");
              setNomSaisi("");
              setErreur(null);
            }}
            className="rounded-t-xl border border-b-0 border-dashed border-border-strong px-3 py-2 text-xs font-medium text-text-muted hover:text-text"
          >
            ＋ Onglet
          </button>
        )}
      </nav>

      {panneau === "renommer" && (
        <Card className="flex flex-wrap items-center gap-2 p-3">
          <input
            autoFocus
            value={nomSaisi}
            onChange={(e) => setNomSaisi(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && validerNom()}
            placeholder="Nouveau nom de l'onglet"
            className="min-w-52 flex-1 rounded-lg border border-border bg-ink px-3 py-2 text-sm outline-none focus:border-coral"
          />
          <Button type="button" onClick={validerNom} disabled={pending}>
            Enregistrer
          </Button>
          <Button type="button" variant="ghost" onClick={() => setPanneau(null)}>
            Annuler
          </Button>
        </Card>
      )}
      {erreur && <p className="text-sm text-danger">{erreur}</p>}

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
          placeholder="Chercher un rôle ou un profil (nom, prénom)"
          className="min-w-48 flex-1 rounded-lg border border-border bg-ink px-3 py-2 text-sm outline-none focus:border-coral"
        />
        {ETATS.map((e) => (
          <button
            key={e.value}
            type="button"
            aria-pressed={filtre === e.value}
            onClick={() => setFiltre(filtre === e.value ? null : e.value)}
            className={cn(
              "rounded-full border-2 px-3.5 py-1.5 text-sm font-semibold transition-colors",
              filtre === e.value ? "border-text bg-text text-ink" : "border-border-strong text-text hover:border-text"
            )}
          >
            {e.label} {compteurs[e.value]}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium">Mode :</span>
        {([null, "selftape", "presentiel"] as const).map((m) => (
          <button
            key={m ?? "tous"}
            type="button"
            aria-pressed={modeFiltre === m}
            onClick={() => setModeFiltre(m)}
            className={cn(
              "rounded-full border-2 px-3.5 py-1.5 text-sm font-semibold transition-colors",
              modeFiltre === m ? "border-text bg-text text-ink" : "border-border-strong text-text hover:border-text"
            )}
          >
            {m ? CASTING_MODE_LABELS[m] : "Tous"}
          </button>
        ))}
        <span className="ml-2 text-sm font-medium">Sur le lien réal :</span>
        {([null, true, false] as const).map((v) => (
          <button
            key={String(v)}
            type="button"
            aria-pressed={visFiltre === v}
            onClick={() => setVisFiltre(v)}
            className={cn(
              "rounded-full border-2 px-3.5 py-1.5 text-sm font-semibold transition-colors",
              visFiltre === v ? "border-text bg-text text-ink" : "border-border-strong text-text hover:border-text"
            )}
          >
            {v === null ? "Tous" : v ? "👁️ Visibles" : "🙈 Invisibles"}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={parAction} onChange={(e) => setParAction(e.target.checked)} className="accent-coral" />
          Ce qui demande une action d&apos;abord
        </label>
        <span className="flex-1" />
        <MenuDeroulant className="relative">
          <summary className={cn(boutonClair, "cursor-pointer list-none [&::-webkit-details-marker]:hidden")}>
            👁️ Visibilité au réal ▾
          </summary>
          <div className="absolute right-0 top-11 z-20 flex w-72 flex-col gap-1 rounded-[10px] border border-border-strong bg-bande p-2 shadow-lg">
            <p className="px-3 py-1 text-xs text-text-muted">
              S&apos;applique aux {visibles.length} rôle{visibles.length > 1 ? "s" : ""} affiché{visibles.length > 1 ? "s" : ""} (onglet, filtres et recherche).
            </p>
            <button type="button" className="rounded-md px-3 py-2 text-left text-sm font-semibold hover:bg-white/45" onClick={() => tousVisibles(true, false)}>
              👁️ Rôles : tout visible
            </button>
            <button type="button" className="rounded-md px-3 py-2 text-left text-sm font-semibold hover:bg-white/45" onClick={() => tousVisibles(false, false)}>
              🙈 Rôles : tout invisible
            </button>
            <button type="button" className="rounded-md px-3 py-2 text-left text-sm font-semibold hover:bg-white/45" onClick={() => tousVisibles(true, true)}>
              👁️ Profils de ces rôles : tous visibles
            </button>
            <button type="button" className="rounded-md px-3 py-2 text-left text-sm font-semibold hover:bg-white/45" onClick={() => tousVisibles(false, true)}>
              🙈 Profils de ces rôles : tous invisibles
            </button>
            <p className="mt-1 border-t border-border-strong px-3 pt-2 text-xs text-text-muted">Lien des agents</p>
            <button type="button" className="rounded-md px-3 py-2 text-left text-sm font-semibold hover:bg-white/45" onClick={() => tousAgents(true)}>
              🤝 Ouvrir ces rôles aux agents
            </button>
            <button type="button" className="rounded-md px-3 py-2 text-left text-sm font-semibold hover:bg-white/45" onClick={() => tousAgents(false)}>
              ✕ Fermer ces rôles aux agents
            </button>
          </div>
        </MenuDeroulant>
        {ongletCourant && (
          <>
            <button
              type="button"
              className={boutonClair}
              onClick={() => {
                setPanneau("renommer");
                setNomSaisi(ongletCourant.nom);
                setErreur(null);
              }}
            >
              Renommer l&apos;onglet
            </button>
            <button type="button" className={boutonClair} onClick={supprimer}>
              Supprimer l&apos;onglet
            </button>
          </>
        )}
      </div>

      {personnesTrouvees.length > 0 && (
        <div className="flex flex-col gap-2 rounded-2xl border-2 border-border-strong bg-ink p-3">
          <p className="text-sm font-semibold text-text">
            👤 {personnesTrouvees.length === 1 ? "1 profil trouvé" : `${personnesTrouvees.length} profils trouvés`} : clique pour aller à sa carte
          </p>
          <div className="flex flex-wrap gap-2">
            {personnesTrouvees.slice(0, 12).map((p) => (
              <button
                key={`${p.roleId}-${p.figurantId}`}
                type="button"
                className={boutonClair}
                onClick={() => allerAuProfil(p.roleId, p.figurantId)}
              >
                → {p.nom} · {p.roleNom}
              </button>
            ))}
            {personnesTrouvees.length > 12 && (
              <span className="self-center text-xs text-text-muted">+{personnesTrouvees.length - 12} : précise le nom</span>
            )}
          </div>
        </div>
      )}

      {visibles.length === 0 ? (
        <Card>
          <p className="liste-vide text-sm text-text-muted">
            {items.length === 0
              ? "Aucun rôle ici pour l'instant : crée-en un ou importe un fichier ci-dessous."
              : "Aucun rôle ne correspond. Change d'onglet, efface la recherche ou le filtre."}
          </p>
        </Card>
      ) : (
        <div ref={grille} className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visibles.map((it) => {
            if (ouverts.has(it.id)) return blocOuvert(it);
            const etat = ETATS.find((e) => e.value === it.etat)!;
            const o = ongletDe(it);
            return (
              <div
                key={it.id}
                id={`role-carte-${it.id}`}
                data-nom-envol={it.nom}
                data-glisse={it.id}
                role="button"
                tabIndex={0}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/plain", it.id);
                  setTenu(it.id);
                }}
                onDragEnd={() => {
                  setTenu(null);
                  setSurvole(null);
                }}
                aria-expanded={ouverts.has(it.id)}
                onClick={() => basculer(it.id)}
                onKeyDown={(e) => e.key === "Enter" && e.target === e.currentTarget && basculer(it.id)}
                className={cn(
                  "carte-role flex min-h-28 cursor-pointer flex-col items-stretch gap-2 rounded-2xl border bg-ink-raised p-3 text-left transition-colors",
                  ouverts.has(it.id) ? "border-2 border-coral" : "border-border hover:border-border-strong",
                  tenu === it.id && "en-glisse"
                )}
              >
                <span className="flex items-start gap-3">
                  <input
                    key={`${it.id}-${it.position}`}
                    type="number"
                    min={1}
                    defaultValue={it.position}
                    title="Numéro d'ordre : change-le pour déplacer le rôle"
                    aria-label={`Numéro d'ordre de ${nomAffiche(it)}`}
                    onClick={(e) => e.stopPropagation()}
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.key === "Enter") e.currentTarget.blur();
                    }}
                    onBlur={(e) => changerNumero(it.id, e.currentTarget.value, it.position)}
                    className="w-14 shrink-0 rounded-lg border-2 border-border-strong bg-ink px-2 py-0.5 text-sm font-semibold tabular-nums outline-none focus:border-coral"
                  />
                  {/* Titre bien visible, à côté du numéro (Loïc, 21/12/2026). */}
                  <span className="min-w-0 flex-1 pt-0.5 text-xl font-extrabold leading-tight text-text [text-wrap:balance]">
                    {nomAffiche(it)}
                    {profilsTrouves.has(it.id) && (
                      <span className="mt-1 block text-xs font-medium [text-wrap:wrap]">
                        👤 {profilsTrouves.get(it.id)!.slice(0, 3).join(", ")}
                        {profilsTrouves.get(it.id)!.length > 3 ? ` +${profilsTrouves.get(it.id)!.length - 3}` : ""}
                      </span>
                    )}
                  </span>
                </span>
                {/* Carte repliée « Portraits » (30/12/2026, choix de Loïc) : une ligne pour situer le rôle, la bande de
                    portraits, les chiffres, puis l'état et les deux réglages. */}
                <span className="-mt-1 text-sm font-medium text-text-muted">
                  {CASTING_MODE_LABELS[it.mode]} · {it.nbProfils > 0 ? `${it.nbProfils} profil${it.nbProfils > 1 ? "s" : ""}` : "aucun profil"}
                  {vueEffective === "all" && o ? ` · 🗂️ ${onglets.find((x) => x.id === o)?.nom}` : ""}
                </span>
                {it.nbProfils > 0 ? (
                  <span
                    className="visages grid grid-cols-5 gap-1.5"
                    // Le portrait pointé s'agrandit (globals.css) ; les autres ne bougent pas.
                    style={{ "--zoom-visage": 1.25 } as CSSProperties}
                  >
                    {it.visages.slice(0, it.nbProfils > 5 ? 4 : 5).map((v) => (
                      // Un clic sur un portrait : la carte s'ouvre et la page va jusqu'à ce profil.
                      <button
                        key={v.figurantId}
                        type="button"
                        title={`Aller à ${v.nom}`}
                        aria-label={`Aller à ${v.nom}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          allerAuProfil(it.id, v.figurantId);
                        }}
                        onKeyDown={(e) => e.stopPropagation()}
                        className="aspect-[3/4] w-full overflow-hidden rounded-lg border border-border-strong bg-ink-raised-2 text-sm font-bold text-text hover:border-text"
                      >
                        {v.photo ? (
                          // eslint-disable-next-line @next/next/no-img-element -- vignette signée (stockage privé), petite, chargée à la demande
                          <img src={v.photo} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                        ) : (
                          v.initiales
                        )}
                      </button>
                    ))}
                    {it.nbProfils > 5 && (
                      <span
                        className="flex aspect-[3/4] w-full items-center justify-center rounded-lg border-2 border-border-strong bg-ink text-base font-bold tabular-nums text-text"
                      >
                        +{it.nbProfils - 4}
                      </span>
                    )}
                  </span>
                ) : (
                  <span className="rounded-lg border-2 border-dashed border-border-strong px-3 py-4 text-center text-sm text-text-muted">
                    Aucun profil pour l&apos;instant
                  </span>
                )}
                {it.nbProfils > 0 && (
                  <span className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs font-semibold text-text">
                    {it.compte.aTraiter > 0 && <span>🎥 {it.compte.aTraiter} à traiter</span>}
                    {it.compte.valides > 0 && (
                      <span>
                        ✅ {it.compte.valides} validé{it.compte.valides > 1 ? "s" : ""}
                      </span>
                    )}
                    {it.nbProfils - it.compte.aTraiter - it.compte.valides > 0 && (
                      <span className="font-medium text-text-muted">⏳ {it.nbProfils - it.compte.aTraiter - it.compte.valides} en attente</span>
                    )}
                  </span>
                )}
                {phraseARegarder(resteARegarder(it)) && <span className="text-sm font-bold text-text">👀 {phraseARegarder(resteARegarder(it))}</span>}
                {it.echeance && (
                  <span className={cn("text-sm text-text", it.echeance.urgent ? "w-fit rounded-lg border-2 border-text px-2 py-0.5 font-bold" : "font-semibold")}>
                    ⏰ {it.echeance.texte}
                  </span>
                )}
                <span className="mt-auto flex flex-wrap items-center gap-1.5 pt-1">
                  <span className={cn("rounded-full px-3 py-1 text-sm font-bold", etat.badge)}>{etat.label}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      changerVisible(it.id, !estVisible(it));
                    }}
                    onKeyDown={(e) => e.stopPropagation()}
                    title={estVisible(it) ? "Visible sur le lien réal : cliquer pour cacher" : "Invisible sur le lien réal : cliquer pour montrer"}
                    className="ml-auto rounded-full border border-border-strong bg-ink px-2.5 py-1 text-xs font-semibold text-text hover:border-text"
                  >
                    {estVisible(it) ? "👁️ Visible" : "🙈 Invisible"}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      changerAgents(it.id, !ouvertAuxAgents(it));
                    }}
                    onKeyDown={(e) => e.stopPropagation()}
                    title={ouvertAuxAgents(it) ? "Ouvert aux agents : cliquer pour fermer" : "Fermé aux agents : cliquer pour ouvrir"}
                    className="rounded-full border border-border-strong bg-ink px-2.5 py-1 text-xs font-semibold text-text hover:border-text"
                  >
                    🤝 {ouvertAuxAgents(it) ? "Agents" : "Sans agents"}
                  </button>
                </span>
                <ResumeAvisReel compte={it.avisReel} />
              </div>
            );
          })}
        </div>
      )}
      <p className="text-xs text-text-muted">Glisse une carte sur un onglet pour la ranger.</p>

      <NewCastingRoleCard
        projetId={projetId}
        categorie={categorie}
        ongletId={ongletCourant?.id ?? null}
        nomOnglet={ongletCourant?.nom ?? null}
        roles={items.map((it) => ({ id: it.id, nom: it.nom, pdfFilename: it.pdfFilename }))}
      />
    </div>
  );
}
