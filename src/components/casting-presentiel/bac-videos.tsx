"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Image from "@/components/ui/image";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { Modale } from "@/components/ui/modale";
import { useConfirmation } from "@/components/ui/confirmation";
import { cn } from "@/lib/cn";
import {
  envoyerVideo,
  declencherAllegement,
  formatTaille,
} from "@/lib/media/upload-video";
import { dateDeTournage } from "@/lib/media/date-tournage";
import { imageDeVideo, envoyerImage } from "@/lib/media/apercu-video";
import {
  ajouterAuBac,
  creerEnvoiApercuBac,
  creerEnvoiBac,
  rangerVideoBac,
  remettreDansLeBac,
  supprimerVideoBac,
} from "@/lib/casting-presentiel/videos-bac";
import {
  suggererProfils,
  type ProfilJournee,
} from "@/lib/casting-presentiel/suggestion-video";

export type VideoBac = {
  id: string;
  path: string;
  url: string | null;
  apercuUrl: string | null;
  nomFichier: string | null;
  filmeeLe: string | null;
  octets: number | null;
};

type Envoi = {
  nom: string;
  pct: number;
  etat: "attente" | "envoi" | "ok" | "erreur";
  erreur?: string;
};
type Rangement = { video: VideoBac; entree: string; nom: string; path: string };

const heureCreneau = (h: string | null) => (h ? h.replace(":", "h") : null);
const TYPE_GLISSE = "application/x-video-bac";

// Bac des vidéos d'une journée de casting présentiel (10/12/2026, rangement repensé le 16/12/2026) : la cheffe dépose
// d'un coup les vidéos du jour depuis son iPhone ; l'équipe les range en les glissant sur la bonne personne de la
// journée (sur téléphone : toucher la vidéo, puis la personne). Chaque vidéo montre une image tirée d'elle-même — plus
// besoin de la lancer pour savoir qui est dessus — et l'heure de tournage désigne le créneau probable.
// Plusieurs vidéos de la même personne (16/12/2026) : on en coche plusieurs, puis on touche la personne (ou on glisse
// l'une des vidéos cochées) et elles partent toutes chez elle ; « ↩ Annuler » les remet toutes dans le bac.
export function BacVideos({
  journeeId,
  dateJournee,
  videos,
  profils,
}: {
  journeeId: string;
  dateJournee: string;
  videos: VideoBac[];
  profils: ProfilJournee[];
}) {
  const router = useRouter();
  const entree = useRef<HTMLInputElement>(null);
  const annulation = useRef<AbortController | null>(null);
  const tentes = useRef(new Set<string>());
  const [envois, setEnvois] = useState<Envoi[]>([]);
  const [enCours, setEnCours] = useState(false);
  const [pending, startTransition] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  const [choisies, setChoisies] = useState<string[]>([]);
  const [glissees, setGlissees] = useState<string[] | null>(null);
  const [survol, setSurvol] = useState<string | null>(null);
  const [voir, setVoir] = useState<VideoBac | null>(null);
  const [apercusLocaux, setApercusLocaux] = useState<Record<string, string>>(
    {},
  );
  const [rangees, setRangees] = useState<Set<string>>(new Set());
  const [dernier, setDernier] = useState<Rangement[] | null>(null);
  const { confirmer, fenetre } = useConfirmation();

  // Ne pas perdre un dépôt en quittant la page par erreur.
  useEffect(() => {
    if (!enCours) return;
    const avertir = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", avertir);
    return () => window.removeEventListener("beforeunload", avertir);
  }, [enCours]);

  // Vidéos sans image d'aperçu (déposées avant le 16/12, ou image ratée sur le téléphone) : on la fabrique ici, une
  // vidéo après l'autre, et on l'enregistre pour tout le monde. Une seule tentative par vidéo et par visite.
  useEffect(() => {
    const manquants = videos.filter(
      (v) => v.url && !v.apercuUrl && !tentes.current.has(v.id),
    );
    if (manquants.length === 0) return;
    let arret = false;
    (async () => {
      for (const v of manquants) {
        if (arret) break;
        tentes.current.add(v.id);
        // Une image commencée va jusqu'au bout, même si la page se rafraîchit entre-temps (sinon la vidéo, déjà notée
        // « tentée », resterait sans aperçu).
        const image = await imageDeVideo(v.url!);
        if (!image) continue;
        setApercusLocaux((prev) => ({
          ...prev,
          [v.id]: URL.createObjectURL(image),
        }));
        const slot = await creerEnvoiApercuBac(journeeId, v.path);
        if (slot.bucket && slot.path && slot.token)
          await envoyerImage(
            { bucket: slot.bucket, path: slot.path, token: slot.token },
            image,
          );
      }
    })();
    return () => {
      arret = true;
    };
  }, [videos, journeeId]);

  async function deposer(fichiers: File[]) {
    if (fichiers.length === 0) return;
    const ctrl = new AbortController();
    annulation.current = ctrl;
    setEnCours(true);
    setEnvois(fichiers.map((f) => ({ nom: f.name, pct: 0, etat: "attente" })));
    const maj = (i: number, e: Partial<Envoi>) =>
      setEnvois((prev) => prev.map((x, j) => (j === i ? { ...x, ...e } : x)));
    // Une vidéo après l'autre : sur la 4G ou le wifi d'un lieu de casting, mieux vaut ne pas tout lancer à la fois.
    for (let i = 0; i < fichiers.length; i++) {
      if (ctrl.signal.aborted) break;
      const f = fichiers[i];
      maj(i, { etat: "envoi" });
      try {
        const filmee = await dateDeTournage(f);
        // L'image d'aperçu se prépare depuis le fichier du téléphone pendant l'envoi de la vidéo.
        const image = imageDeVideo(f);
        const path = await envoyerVideo({
          file: f,
          signal: ctrl.signal,
          onProgress: (p) => maj(i, { pct: p.pct }),
          createSlot: () => creerEnvoiBac(journeeId),
          logContext: { source: "equipe" },
        });
        const r = await ajouterAuBac({
          journeeId,
          path,
          nomFichier: f.name,
          filmeeLe: filmee?.toISOString() ?? null,
          octets: f.size,
        });
        if (r.error) throw new Error(r.error);
        const apercu = await image;
        if (apercu) {
          const slot = await creerEnvoiApercuBac(journeeId, path);
          if (slot.bucket && slot.path && slot.token)
            await envoyerImage(
              { bucket: slot.bucket, path: slot.path, token: slot.token },
              apercu,
            );
        }
        maj(i, { etat: "ok", pct: 100 });
        router.refresh();
      } catch (e) {
        if (ctrl.signal.aborted) break;
        maj(i, {
          etat: "erreur",
          erreur: e instanceof Error ? e.message : "Envoi impossible.",
        });
      }
    }
    setEnCours(false);
    annulation.current = null;
    router.refresh();
  }

  function ranger(lot: VideoBac[], profil: ProfilJournee) {
    if (lot.length === 0) return;
    const ids = lot.map((v) => v.id);
    setErreur(null);
    setChoisies([]);
    setGlissees(null);
    setSurvol(null);
    setVoir(null);
    setDernier(null);
    setRangees((prev) => new Set([...prev, ...ids]));
    startTransition(async () => {
      const faits: Rangement[] = [];
      const rates: string[] = [];
      // Une vidéo après l'autre : chaque rangement déplace un fichier et met la carte à jour.
      for (const video of lot) {
        const r = await rangerVideoBac(video.id, profil.castingEntryId);
        if (r.error || !r.path) {
          rates.push(video.id);
          if (!faits.length && lot.length === 1)
            setErreur(r.error ?? "Rangement impossible.");
          continue;
        }
        faits.push({
          video,
          entree: profil.castingEntryId,
          nom: profil.prenomNom ?? profil.nom,
          path: r.path,
        });
        // Version allégée pour le lien réal, comme une vidéo ajoutée depuis la carte.
        declencherAllegement(r.path);
      }
      if (rates.length) {
        setRangees((prev) => {
          const next = new Set(prev);
          rates.forEach((id) => next.delete(id));
          return next;
        });
        if (lot.length > 1)
          setErreur(
            `${rates.length} vidéo${rates.length > 1 ? "s n'ont" : " n'a"} pas pu être rangée${rates.length > 1 ? "s" : ""} : réessaie.`,
          );
      }
      if (faits.length) setDernier(faits);
      router.refresh();
    });
  }

  function annulerDernier() {
    if (!dernier) return;
    const lot = dernier;
    setErreur(null);
    startTransition(async () => {
      const restants: Rangement[] = [];
      let message: string | null = null;
      for (const d of lot) {
        const r = await remettreDansLeBac({
          journeeId,
          castingEntryId: d.entree,
          path: d.path,
          nomFichier: d.video.nomFichier,
          filmeeLe: d.video.filmeeLe,
          octets: d.video.octets,
        });
        if (r.error) {
          restants.push(d);
          message = r.error;
        }
      }
      setErreur(message);
      setDernier(restants.length ? restants : null);
      router.refresh();
    });
  }

  function basculer(id: string) {
    setChoisies((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  async function supprimer(video: VideoBac) {
    if (
      !(await confirmer({
        titre: "Supprimer cette vidéo du bac ?",
        detail:
          "Elle est effacée définitivement, sans être rangée chez personne.",
        efface: `efface-${video.id}`,
      }))
    )
      return;
    setErreur(null);
    setRangees((prev) => new Set(prev).add(video.id));
    startTransition(async () => {
      const r = await supprimerVideoBac(video.id);
      if (r.error) {
        setRangees((prev) => {
          const next = new Set(prev);
          next.delete(video.id);
          return next;
        });
        setErreur(r.error);
      } else router.refresh();
    });
  }

  const faits = envois.filter((e) => e.etat === "ok").length;
  const aRanger = videos.filter((v) => !rangees.has(v.id));
  const gens = [...profils].sort(
    (a, b) =>
      (a.heureDebut ?? "99").localeCompare(b.heureDebut ?? "99") ||
      (a.prenomNom ?? a.nom).localeCompare(b.prenomNom ?? b.nom, "fr"),
  );
  const parIds = (ids: string[]) =>
    ids
      .map((id) => aRanger.find((v) => v.id === id))
      .filter((v): v is VideoBac => !!v);
  // Vidéos en main : celles qu'on glisse, sinon celles qui sont cochées.
  const actives = parIds(glissees ?? choisies);
  // ⭐ sur les personnes du créneau d'au moins une des vidéos en main.
  const suggeres = new Set(
    actives.flatMap((v) => [...suggererProfilsIds(v, dateJournee, profils)]),
  );
  const apercu = (v: VideoBac) => v.apercuUrl ?? apercusLocaux[v.id] ?? null;
  // Déroulant « Ranger chez… » (gardé à la demande de Loïc, 16/12) : un choix range tout de suite, « ↩ Annuler » rattrape
  // une erreur. Les personnes du créneau des vidéos passent en tête, marquées ⭐.
  const deroulant = (lot: VideoBac[], libelle: string, etiquette: string) => {
    const etoiles = new Set(
      lot.flatMap((v) => [...suggererProfilsIds(v, dateJournee, profils)]),
    );
    const ordre = [...gens].sort(
      (a, b) =>
        Number(etoiles.has(b.castingEntryId)) -
        Number(etoiles.has(a.castingEntryId)),
    );
    return (
      <Select
        value=""
        disabled={pending || gens.length === 0}
        aria-label={etiquette}
        className="min-w-0 text-xs"
        onChange={(e) => {
          const p = gens.find((g) => g.castingEntryId === e.target.value);
          if (p) ranger(lot, p);
        }}
      >
        <option value="">{libelle}</option>
        {ordre.map((p) => (
          <option key={p.castingEntryId} value={p.castingEntryId}>
            {etoiles.has(p.castingEntryId) ? "⭐ " : ""}
            {heureCreneau(p.heureDebut) ?? "Sans créneau"} ·{" "}
            {p.prenomNom ?? p.nom}
          </option>
        ))}
      </Select>
    );
  };
  const nbActives = actives.length;
  const lesVideos = nbActives > 1 ? `les ${nbActives} vidéos` : "la vidéo";
  const suggeresVoir = voir
    ? suggererProfilsIds(voir, dateJournee, profils)
    : new Set<string>();
  // Ligne « rangée chez … · ↩ Annuler » : entre les vidéos et les gens, pour rester sous les yeux sur téléphone.
  const ligneRangement = dernier && (
    <div
      role="status"
      className="flex flex-wrap items-center gap-2 rounded-lg border border-border-strong p-2 text-sm"
    >
      <span>
        {dernier.length > 1 ? (
          <>✓ {dernier.length} vidéos rangées chez </>
        ) : (
          <>
            ✓ Vidéo
            {dernier[0].video.filmeeLe
              ? ` de ${suggererProfils(dernier[0].video.filmeeLe, dateJournee, []).heure}`
              : ""}{" "}
            rangée chez{" "}
          </>
        )}
        <b>{dernier[0].nom}</b>.
      </span>
      <Button
        type="button"
        variant="secondary"
        taille="petit"
        disabled={pending}
        onClick={annulerDernier}
      >
        ↩ Annuler{dernier.length > 1 ? " les " + dernier.length : ""}
      </Button>
      <Button
        type="button"
        variant="ghost"
        taille="petit"
        onClick={() => setDernier(null)}
      >
        OK
      </Button>
    </div>
  );

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold">📹 Vidéos du jour</h2>
        <span className="text-sm">
          {aRanger.length === 0
            ? "Bac vide"
            : `${aRanger.length} vidéo${aRanger.length > 1 ? "s" : ""} à ranger`}
        </span>
        <span className="ml-auto flex gap-2">
          <input
            ref={entree}
            type="file"
            accept="video/*"
            multiple
            hidden
            onChange={(e) => {
              const fichiers = Array.from(e.target.files ?? []);
              e.target.value = "";
              deposer(fichiers);
            }}
          />
          <Button
            type="button"
            disabled={enCours}
            onClick={() => entree.current?.click()}
          >
            📹 Déposer des vidéos
          </Button>
        </span>
      </div>
      <p className="text-xs text-text-muted">
        Depuis l&apos;iPhone : choisis d&apos;un coup toutes les vidéos de la
        journée dans Photos. Ensuite,{" "}
        <strong className="text-text">
          glisse chaque vidéo sur la bonne personne
        </strong>{" "}
        (sur téléphone : touche la vidéo, puis la personne). Plusieurs vidéos de
        la même personne : coche-les, puis touche la personne. L&apos;heure de
        tournage désigne le créneau probable.
      </p>

      {envois.length > 0 && (
        <div className="flex flex-col gap-1 rounded-lg border border-border-strong p-2 text-sm">
          <div className="flex items-center gap-2">
            <b>
              {enCours ? "Envoi en cours" : "Envoi terminé"} : {faits}/
              {envois.length}
            </b>
            {enCours && (
              <Button
                type="button"
                variant="secondary"
                taille="petit"
                onClick={() => annulation.current?.abort()}
              >
                Arrêter
              </Button>
            )}
            {!enCours && (
              <Button
                type="button"
                variant="ghost"
                taille="petit"
                onClick={() => setEnvois([])}
              >
                Masquer
              </Button>
            )}
          </div>
          {enCours && (
            <p className="text-xs">
              Garde cette page ouverte jusqu&apos;à la fin de l&apos;envoi.
            </p>
          )}
          {envois.map((e, i) => (
            <p key={i} className="text-xs">
              {e.etat === "ok"
                ? "✓"
                : e.etat === "erreur"
                  ? "✗"
                  : e.etat === "envoi"
                    ? "⏳"
                    : "·"}{" "}
              {e.nom}
              {e.etat === "envoi" ? ` — ${e.pct} %` : ""}
              {e.etat === "erreur" ? ` — ${e.erreur}` : ""}
            </p>
          ))}
        </div>
      )}

      {aRanger.length === 0 && ligneRangement}

      {erreur && (
        <p role="alert" className="text-sm text-danger">
          {erreur}
        </p>
      )}

      {aRanger.length > 0 && (
        <>
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold">À ranger</h3>
              {choisies.length > 0 && (
                <span className="text-sm font-semibold">
                  ✓ {choisies.length} cochée{choisies.length > 1 ? "s" : ""}
                </span>
              )}
              {aRanger.length > 1 && choisies.length < aRanger.length && (
                <Button
                  type="button"
                  variant="secondary"
                  taille="petit"
                  disabled={pending}
                  onClick={() => setChoisies(aRanger.map((v) => v.id))}
                >
                  Tout cocher
                </Button>
              )}
              {choisies.length > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  taille="petit"
                  onClick={() => setChoisies([])}
                >
                  Tout décocher
                </Button>
              )}
              {choisies.length > 0 && (
                <span className="w-60 max-sm:w-full">
                  {deroulant(
                    parIds(choisies),
                    choisies.length > 1
                      ? `Ranger les ${choisies.length} chez…`
                      : "Ranger chez…",
                    "Ranger les vidéos cochées chez…",
                  )}
                </span>
              )}
            </div>
            {/* Sur téléphone : une seule rangée qui défile sur le côté, pour garder les gens de la journée juste en dessous. */}
            <div className="flex flex-wrap gap-3 max-sm:-mx-1 max-sm:snap-x max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:px-1 max-sm:pb-2">
              {aRanger.map((v) => {
                const s = suggererProfils(v.filmeeLe, dateJournee, profils);
                const probable =
                  s.raison === "creneau" || s.raison === "proche"
                    ? s.profils[0]
                    : null;
                const estChoisie = choisies.includes(v.id);
                const image = apercu(v);
                return (
                  <div
                    key={v.id}
                    id={`efface-${v.id}`}
                    draggable={!pending}
                    onDragStart={(e) => {
                      // Glisser une vidéo cochée emporte toutes les vidéos cochées.
                      const lot = estChoisie ? choisies : [v.id];
                      e.dataTransfer.setData(TYPE_GLISSE, lot.join(","));
                      e.dataTransfer.effectAllowed = "move";
                      setGlissees(lot);
                    }}
                    onDragEnd={() => {
                      setGlissees(null);
                      setSurvol(null);
                    }}
                    className={cn(
                      "flex w-36 cursor-grab flex-col gap-1.5 rounded-xl border-2 bg-ink p-1.5 active:cursor-grabbing max-sm:w-32 max-sm:shrink-0 max-sm:snap-start sm:w-40",
                      estChoisie
                        ? "border-text ring-2 ring-text"
                        : "border-border-strong",
                      glissees?.includes(v.id) && "en-glisse",
                    )}
                  >
                    <button
                      type="button"
                      aria-pressed={estChoisie}
                      aria-label={
                        estChoisie
                          ? "Vidéo cochée : touche-la pour la décocher, ou touche la personne pour ranger"
                          : "Cocher cette vidéo pour la ranger"
                      }
                      onClick={() => basculer(v.id)}
                      className="relative aspect-[3/4] overflow-hidden rounded-lg border border-border bg-ink-raised"
                    >
                      {image ? (
                        // eslint-disable-next-line @next/next/no-img-element -- image d'aperçu signée ou fabriquée dans le navigateur
                        <img
                          src={image}
                          alt=""
                          draggable={false}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="flex h-full items-center justify-center p-2 text-center text-xs text-text-muted">
                          {v.url
                            ? "Image en préparation…"
                            : "Aperçu indisponible"}
                        </span>
                      )}
                      {estChoisie && (
                        <span className="absolute inset-x-1 top-1 rounded-md bg-text px-1.5 py-0.5 text-center text-xs font-semibold text-ink">
                          ✓ Cochée
                        </span>
                      )}
                    </button>
                    <p className="text-sm font-semibold tabular-nums">
                      {s.heure ? `🕐 ${s.heure}` : "Heure inconnue"}
                    </p>
                    {s.raison === "autre-jour" && s.jour && (
                      <p className="text-xs font-medium">
                        ⚠️ Filmée le{" "}
                        {s.jour.split("-").reverse().slice(0, 2).join("/")}
                      </p>
                    )}
                    {probable && (
                      <Button
                        type="button"
                        taille="petit"
                        disabled={pending}
                        onClick={() => ranger([v], probable)}
                        className="justify-start"
                      >
                        <span className="truncate">
                          → {probable.prenomNom ?? probable.nom}
                        </span>
                      </Button>
                    )}
                    {deroulant(
                      [v],
                      probable ? "Autre…" : "Chez qui ?",
                      "Ranger cette vidéo chez…",
                    )}
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        taille="petit"
                        disabled={!v.url}
                        onClick={() => setVoir(v)}
                      >
                        ▶ Voir
                      </Button>
                      <Button
                        type="button"
                        variant="ghostDanger"
                        taille="icone"
                        className="ml-auto"
                        disabled={pending}
                        title="Supprimer cette vidéo du bac"
                        aria-label="Supprimer cette vidéo du bac"
                        onClick={() => supprimer(v)}
                      >
                        🗑
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {ligneRangement}

          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold">
              Les gens de la journée
              {nbActives > 0 ? (
                <span className="ml-2 font-normal">
                  —{" "}
                  {glissees
                    ? `lâche ${lesVideos} sur la bonne personne`
                    : `touche la personne qui est sur ${lesVideos}`}
                </span>
              ) : null}
            </h3>
            {gens.length === 0 ? (
              <p className="text-sm text-text-muted">
                Personne de la journée n&apos;a encore de carte dans un rôle :
                ajoute d&apos;abord les profils à la journée.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {gens.map((p) => {
                  const id = p.castingEntryId;
                  const suggere = suggeres.has(id);
                  const dessus = survol === id;
                  const n = p.videosRangees ?? 0;
                  return (
                    <div
                      key={id}
                      onDragOver={(e) => {
                        if (!e.dataTransfer.types.includes(TYPE_GLISSE)) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = "move";
                        if (survol !== id) setSurvol(id);
                      }}
                      onDragLeave={(e) => {
                        if (
                          !e.currentTarget.contains(
                            e.relatedTarget as Node | null,
                          )
                        )
                          setSurvol((s) => (s === id ? null : s));
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        ranger(
                          parIds(
                            e.dataTransfer.getData(TYPE_GLISSE).split(","),
                          ),
                          p,
                        );
                      }}
                      className={cn(
                        "rounded-xl border-2 transition-colors",
                        glissees && "cible-depot",
                        glissees && dessus && "cible-depot-dessus",
                        dessus
                          ? "border-dashed border-text bg-ink-raised"
                          : suggere
                            ? "border-text"
                            : "border-border-strong",
                      )}
                    >
                      <button
                        type="button"
                        disabled={choisies.length === 0 || pending}
                        onClick={() => ranger(parIds(choisies), p)}
                        className="flex w-full items-center gap-3 p-2 text-left disabled:cursor-default"
                      >
                        <span className="relative h-16 w-12 shrink-0 overflow-hidden rounded-lg border border-border bg-ink-raised">
                          {p.portraitUrl ? (
                            <Image
                              src={p.portraitUrl}
                              alt=""
                              fill
                              sizes="48px"
                              className="object-cover"
                            />
                          ) : (
                            <span
                              className="flex h-full items-center justify-center text-lg"
                              aria-hidden="true"
                            >
                              👤
                            </span>
                          )}
                        </span>
                        <span className="flex min-w-0 flex-col">
                          <span className="text-base font-bold tabular-nums">
                            {heureCreneau(p.heureDebut) ?? "Sans créneau"}
                          </span>
                          <span className="truncate text-sm font-semibold">
                            {p.prenomNom ?? p.nom}
                          </span>
                          {p.role && (
                            <span className="truncate text-xs text-text-muted">
                              {p.role}
                            </span>
                          )}
                          <span className="text-xs">
                            {n > 0
                              ? `🎬 ${n} vidéo${n > 1 ? "s" : ""} rangée${n > 1 ? "s" : ""}`
                              : "Pas encore de vidéo"}
                          </span>
                          {suggere && (
                            <span className="text-xs font-semibold">
                              ⭐ Créneau de la vidéo
                            </span>
                          )}
                          {dessus && (
                            <span className="text-xs font-semibold">
                              Lâche ici pour ranger
                              {nbActives > 1 ? ` les ${nbActives}` : ""}
                            </span>
                          )}
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      {voir && (
        <Modale
          titre={(() => {
            const h = suggererProfils(voir.filmeeLe, dateJournee, []).heure;
            return h ? `Vidéo filmée à ${h}` : "Vidéo du bac";
          })()}
          sousTitre={
            [voir.nomFichier, voir.octets ? formatTaille(voir.octets) : null]
              .filter(Boolean)
              .join(" · ") || undefined
          }
          onClose={() => setVoir(null)}
          large
        >
          <video
            src={voir.url ?? undefined}
            poster={apercu(voir) ?? undefined}
            controls
            autoPlay
            playsInline
            className="max-h-[60vh] w-full rounded-lg bg-black"
          />
          <div className="flex flex-col gap-2">
            <p className="text-sm font-semibold">Ranger chez :</p>
            <div className="flex flex-wrap gap-2">
              {[...gens]
                .sort(
                  (a, b) =>
                    Number(suggeresVoir.has(b.castingEntryId)) -
                    Number(suggeresVoir.has(a.castingEntryId)),
                )
                .map((p) => (
                  <Button
                    key={p.castingEntryId}
                    type="button"
                    variant="secondary"
                    taille="petit"
                    disabled={pending}
                    onClick={() => ranger([voir], p)}
                  >
                    {suggeresVoir.has(p.castingEntryId) ? "⭐ " : ""}
                    {heureCreneau(p.heureDebut)
                      ? `${heureCreneau(p.heureDebut)} · `
                      : ""}
                    {p.prenomNom ?? p.nom}
                  </Button>
                ))}
            </div>
          </div>
        </Modale>
      )}
      {fenetre}
    </Card>
  );
}

function suggererProfilsIds(
  video: VideoBac,
  dateJournee: string,
  profils: ProfilJournee[],
): Set<string> {
  const s = suggererProfils(video.filmeeLe, dateJournee, profils);
  return new Set(
    s.raison === "creneau" || s.raison === "proche"
      ? s.profils.map((p) => p.castingEntryId)
      : [],
  );
}
