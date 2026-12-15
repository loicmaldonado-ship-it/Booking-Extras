"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Image from "@/components/ui/image";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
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
  const [choisie, setChoisie] = useState<string | null>(null);
  const [glissee, setGlissee] = useState<string | null>(null);
  const [survol, setSurvol] = useState<string | null>(null);
  const [voir, setVoir] = useState<VideoBac | null>(null);
  const [apercusLocaux, setApercusLocaux] = useState<Record<string, string>>(
    {},
  );
  const [rangees, setRangees] = useState<Set<string>>(new Set());
  const [dernier, setDernier] = useState<Rangement | null>(null);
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

  function ranger(video: VideoBac, profil: ProfilJournee) {
    setErreur(null);
    setChoisie(null);
    setGlissee(null);
    setSurvol(null);
    setVoir(null);
    setRangees((prev) => new Set(prev).add(video.id));
    startTransition(async () => {
      const r = await rangerVideoBac(video.id, profil.castingEntryId);
      if (r.error || !r.path) {
        setRangees((prev) => {
          const next = new Set(prev);
          next.delete(video.id);
          return next;
        });
        setErreur(r.error ?? "Rangement impossible.");
        return;
      }
      setDernier({
        video,
        entree: profil.castingEntryId,
        nom: profil.prenomNom ?? profil.nom,
        path: r.path,
      });
      // Version allégée pour le lien réal, comme une vidéo ajoutée depuis la carte.
      declencherAllegement(r.path);
      router.refresh();
    });
  }

  function annulerDernier() {
    if (!dernier) return;
    const d = dernier;
    setErreur(null);
    startTransition(async () => {
      const r = await remettreDansLeBac({
        journeeId,
        castingEntryId: d.entree,
        path: d.path,
        nomFichier: d.video.nomFichier,
        filmeeLe: d.video.filmeeLe,
        octets: d.video.octets,
      });
      if (r.error) {
        setErreur(r.error);
        return;
      }
      setDernier(null);
      router.refresh();
    });
  }

  async function supprimer(video: VideoBac) {
    if (
      !(await confirmer({
        titre: "Supprimer cette vidéo du bac ?",
        detail:
          "Elle est effacée définitivement, sans être rangée chez personne.",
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
  const active = aRanger.find((v) => v.id === (glissee ?? choisie)) ?? null;
  const suggestionsActive = active
    ? suggererProfils(active.filmeeLe, dateJournee, profils)
    : null;
  const suggeres = new Set(
    suggestionsActive &&
      (suggestionsActive.raison === "creneau" ||
        suggestionsActive.raison === "proche")
      ? suggestionsActive.profils.map((p) => p.castingEntryId)
      : [],
  );
  const apercu = (v: VideoBac) => v.apercuUrl ?? apercusLocaux[v.id] ?? null;
  const parId = (id: string | null) => aRanger.find((v) => v.id === id) ?? null;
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
        ✓ Vidéo
        {dernier.video.filmeeLe
          ? ` de ${suggererProfils(dernier.video.filmeeLe, dateJournee, []).heure}`
          : ""}{" "}
        rangée chez <b>{dernier.nom}</b>.
      </span>
      <Button
        type="button"
        variant="secondary"
        taille="petit"
        disabled={pending}
        onClick={annulerDernier}
      >
        ↩ Annuler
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
        (sur téléphone : touche la vidéo, puis la personne). L&apos;heure de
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
            <h3 className="text-sm font-semibold">À ranger</h3>
            {/* Sur téléphone : une seule rangée qui défile sur le côté, pour garder les gens de la journée juste en dessous. */}
            <div className="flex flex-wrap gap-3 max-sm:-mx-1 max-sm:snap-x max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:px-1 max-sm:pb-2">
              {aRanger.map((v) => {
                const s = suggererProfils(v.filmeeLe, dateJournee, profils);
                const probable =
                  s.raison === "creneau" || s.raison === "proche"
                    ? s.profils[0]
                    : null;
                const estChoisie = choisie === v.id;
                const image = apercu(v);
                return (
                  <div
                    key={v.id}
                    draggable={!pending}
                    onDragStart={(e) => {
                      e.dataTransfer.setData(TYPE_GLISSE, v.id);
                      e.dataTransfer.effectAllowed = "move";
                      setGlissee(v.id);
                    }}
                    onDragEnd={() => {
                      setGlissee(null);
                      setSurvol(null);
                    }}
                    className={cn(
                      "flex w-36 cursor-grab flex-col gap-1.5 rounded-xl border-2 bg-ink p-1.5 active:cursor-grabbing max-sm:w-32 max-sm:shrink-0 max-sm:snap-start sm:w-40",
                      estChoisie
                        ? "border-text ring-2 ring-text"
                        : "border-border-strong",
                      glissee === v.id && "opacity-50",
                    )}
                  >
                    <button
                      type="button"
                      aria-pressed={estChoisie}
                      aria-label={
                        estChoisie
                          ? "Vidéo choisie : touche la personne pour la ranger"
                          : "Choisir cette vidéo pour la ranger"
                      }
                      onClick={() => setChoisie(estChoisie ? null : v.id)}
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
                          ✓ Choisie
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
                        onClick={() => ranger(v, probable)}
                        className="justify-start"
                      >
                        <span className="truncate">
                          → {probable.prenomNom ?? probable.nom}
                        </span>
                      </Button>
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
              {active ? (
                <span className="ml-2 font-normal">
                  —{" "}
                  {glissee
                    ? "lâche la vidéo sur la bonne personne"
                    : "touche la personne qui est sur la vidéo"}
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
                        const v = parId(e.dataTransfer.getData(TYPE_GLISSE));
                        if (v) ranger(v, p);
                      }}
                      className={cn(
                        "rounded-xl border-2 transition-colors",
                        dessus
                          ? "border-dashed border-text bg-ink-raised"
                          : suggere
                            ? "border-text"
                            : "border-border-strong",
                      )}
                    >
                      <button
                        type="button"
                        disabled={!choisie || pending}
                        onClick={() => {
                          const v = parId(choisie);
                          if (v) ranger(v, p);
                        }}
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
                    onClick={() => ranger(voir, p)}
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
