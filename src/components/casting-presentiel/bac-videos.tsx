"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { envoyerVideo, declencherAllegement, formatTaille } from "@/lib/media/upload-video";
import { dateDeTournage } from "@/lib/media/date-tournage";
import { ajouterAuBac, creerEnvoiBac, rangerVideoBac, supprimerVideoBac } from "@/lib/casting-presentiel/videos-bac";
import { suggererProfils, type ProfilJournee } from "@/lib/casting-presentiel/suggestion-video";

export type VideoBac = {
  id: string;
  url: string | null;
  nomFichier: string | null;
  filmeeLe: string | null;
  octets: number | null;
};

type Envoi = { nom: string; pct: number; etat: "attente" | "envoi" | "ok" | "erreur"; erreur?: string };

const heureCreneau = (h: string | null) => (h ? h.replace(":", "h") : "heure à fixer");

// Bac des vidéos d'une journée de casting présentiel (10/12/2026) : la cheffe dépose d'un coup les vidéos du jour depuis
// son iPhone ; l'équipe (ex. Jodie) les range ensuite dans la carte du bon profil. L'heure de tournage lue dans la vidéo
// propose le profil du créneau correspondant : il n'y a plus qu'à confirmer.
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
  const [envois, setEnvois] = useState<Envoi[]>([]);
  const [enCours, setEnCours] = useState(false);
  const [pending, startTransition] = useTransition();
  const [occupe, setOccupe] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [choix, setChoix] = useState<Record<string, string>>({});

  // Ne pas perdre un dépôt en quittant la page par erreur.
  useEffect(() => {
    if (!enCours) return;
    const avertir = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", avertir);
    return () => window.removeEventListener("beforeunload", avertir);
  }, [enCours]);

  async function deposer(fichiers: File[]) {
    if (fichiers.length === 0) return;
    const ctrl = new AbortController();
    annulation.current = ctrl;
    setEnCours(true);
    setEnvois(fichiers.map((f) => ({ nom: f.name, pct: 0, etat: "attente" })));
    const maj = (i: number, e: Partial<Envoi>) => setEnvois((prev) => prev.map((x, j) => (j === i ? { ...x, ...e } : x)));
    // Une vidéo après l'autre : sur la 4G ou le wifi d'un lieu de casting, mieux vaut ne pas tout lancer à la fois.
    for (let i = 0; i < fichiers.length; i++) {
      if (ctrl.signal.aborted) break;
      const f = fichiers[i];
      maj(i, { etat: "envoi" });
      try {
        const filmee = await dateDeTournage(f);
        const path = await envoyerVideo({
          file: f,
          signal: ctrl.signal,
          onProgress: (p) => maj(i, { pct: p.pct }),
          createSlot: () => creerEnvoiBac(journeeId),
          logContext: { source: "equipe" },
        });
        const r = await ajouterAuBac({ journeeId, path, nomFichier: f.name, filmeeLe: filmee?.toISOString() ?? null, octets: f.size });
        if (r.error) throw new Error(r.error);
        maj(i, { etat: "ok", pct: 100 });
        router.refresh();
      } catch (e) {
        if (ctrl.signal.aborted) break;
        maj(i, { etat: "erreur", erreur: e instanceof Error ? e.message : "Envoi impossible." });
      }
    }
    setEnCours(false);
    annulation.current = null;
    router.refresh();
  }

  function ranger(videoId: string, castingEntryId: string) {
    setErreur(null);
    setOccupe(videoId);
    startTransition(async () => {
      const r = await rangerVideoBac(videoId, castingEntryId);
      setOccupe(null);
      if (r.error) {
        setErreur(r.error);
        return;
      }
      // Version allégée pour le lien réal, comme une vidéo ajoutée depuis la carte.
      if (r.path) declencherAllegement(r.path);
      router.refresh();
    });
  }

  function supprimer(videoId: string) {
    if (!confirm("Supprimer cette vidéo du bac ? Elle sera effacée définitivement.")) return;
    setErreur(null);
    setOccupe(videoId);
    startTransition(async () => {
      const r = await supprimerVideoBac(videoId);
      setOccupe(null);
      if (r.error) setErreur(r.error);
      else router.refresh();
    });
  }

  const faits = envois.filter((e) => e.etat === "ok").length;
  const profilsTries = [...profils].sort((a, b) => (a.heureDebut ?? "99").localeCompare(b.heureDebut ?? "99") || a.nom.localeCompare(b.nom));

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold">📹 Vidéos du jour</h2>
        <span className="text-sm">
          {videos.length === 0 ? "Bac vide" : `${videos.length} vidéo${videos.length > 1 ? "s" : ""} à ranger`}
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
          <Button type="button" disabled={enCours} onClick={() => entree.current?.click()}>
            📹 Déposer des vidéos
          </Button>
        </span>
      </div>
      <p className="text-xs text-text-muted">
        Depuis l&apos;iPhone : choisis d&apos;un coup toutes les vidéos de la journée dans Photos. Elles arrivent ici ; on les
        range ensuite dans la carte de chaque profil (l&apos;heure de tournage propose le bon créneau).
      </p>

      {envois.length > 0 && (
        <div className="flex flex-col gap-1 rounded-lg border border-border-strong p-2 text-sm">
          <div className="flex items-center gap-2">
            <b>
              {enCours ? "Envoi en cours" : "Envoi terminé"} : {faits}/{envois.length}
            </b>
            {enCours && (
              <Button type="button" variant="secondary" taille="petit" onClick={() => annulation.current?.abort()}>
                Arrêter
              </Button>
            )}
            {!enCours && (
              <Button type="button" variant="ghost" taille="petit" onClick={() => setEnvois([])}>
                Masquer
              </Button>
            )}
          </div>
          {enCours && <p className="text-xs">Garde cette page ouverte jusqu&apos;à la fin de l&apos;envoi.</p>}
          {envois.map((e, i) => (
            <p key={i} className="text-xs">
              {e.etat === "ok" ? "✓" : e.etat === "erreur" ? "✗" : e.etat === "envoi" ? "⏳" : "·"} {e.nom}
              {e.etat === "envoi" ? ` — ${e.pct} %` : ""}
              {e.etat === "erreur" ? ` — ${e.erreur}` : ""}
            </p>
          ))}
        </div>
      )}

      {erreur && (
        <p role="alert" className="text-sm text-danger">
          {erreur}
        </p>
      )}

      {videos.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {videos.map((v) => {
            const s = suggererProfils(v.filmeeLe, dateJournee, profils);
            const autre = choix[v.id] ?? "";
            return (
              <div key={v.id} className="flex flex-col gap-2 rounded-xl border border-border-strong bg-ink p-2">
                {v.url ? (
                  <video src={v.url} controls preload="metadata" playsInline className="aspect-video w-full rounded-lg bg-black" />
                ) : (
                  <div className="flex aspect-video items-center justify-center rounded-lg border border-border text-xs">Aperçu indisponible</div>
                )}
                <p className="text-sm font-semibold">
                  {s.heure ? `Filmée à ${s.heure}` : "Heure de tournage inconnue"}
                  <span className="ml-1 text-xs font-normal text-text-muted">
                    {v.nomFichier ?? ""}
                    {v.octets ? ` · ${formatTaille(v.octets)}` : ""}
                  </span>
                </p>
                {s.raison === "autre-jour" && s.jour && (
                  <p className="text-xs font-medium">⚠️ Filmée un autre jour ({s.jour.split("-").reverse().slice(0, 2).join("/")}).</p>
                )}
                {s.profils.length > 0 && (
                  <div className="flex flex-col gap-1">
                    <p className="text-xs">{s.raison === "creneau" ? "Dans le créneau de :" : "Créneau le plus proche :"}</p>
                    {s.profils.map((p) => (
                      <Button key={p.castingEntryId} type="button" taille="petit" disabled={pending} onClick={() => ranger(v.id, p.castingEntryId)}>
                        {occupe === v.id ? "Rangement…" : `→ ${p.nom}`}
                        <span className="text-xs font-normal">({heureCreneau(p.heureDebut)})</span>
                      </Button>
                    ))}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <Select
                    value={autre}
                    onChange={(e) => setChoix((prev) => ({ ...prev, [v.id]: e.target.value }))}
                    className="min-w-0 flex-1 text-xs"
                    aria-label="Ranger chez un autre profil de la journée"
                  >
                    <option value="">{s.profils.length > 0 ? "Autre profil…" : "Choisir le profil…"}</option>
                    {profilsTries.map((p) => (
                      <option key={p.castingEntryId} value={p.castingEntryId}>
                        {heureCreneau(p.heureDebut)} · {p.nom}
                      </option>
                    ))}
                  </Select>
                  <Button type="button" variant="secondary" taille="petit" disabled={pending || !autre} onClick={() => ranger(v.id, autre)}>
                    Ranger
                  </Button>
                  <Button type="button" variant="ghost" taille="petit" disabled={pending} onClick={() => supprimer(v.id)}>
                    🗑 Supprimer
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
