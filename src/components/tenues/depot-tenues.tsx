"use client";

import { useConfirmation } from "@/components/ui/confirmation";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Badge, Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/field";
import { ZoomableImage } from "@/components/ui/zoomable-image";
import { cn } from "@/lib/cn";
import { ACCEPT_IMAGES, prepareImage } from "@/lib/media/compress-image";
import { deposerPhotoTenue, ecrireFigurantTenue, retirerPhotoTenue } from "@/lib/tenues/public-actions";
import { PHOTOS_MAX, STATUT_PHOTO_LIBELLE, type DemandeTenue, type ImageMoodboard } from "@/lib/tenues/types";

// Page de dépôt (côté personne) : moodboard, envoi de photos, retour de l'équipe, fil d'échanges.

const TON = { a_voir: "default", validee: "turquoise", a_revoir: "danger" } as const;

export function DepotTenues({ token, demande: d, moodboard }: { token: string; demande: DemandeTenue; moodboard: ImageMoodboard[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  const [avancement, setAvancement] = useState<string | null>(null);
  const [legende, setLegende] = useState("");
  const [message, setMessage] = useState("");
  const fichierRef = useRef<HTMLInputElement>(null);

  const galerieMood = moodboard.filter((m) => m.url).map((m) => ({ src: m.url!, alt: "Moodboard" }));
  const galerie = d.photos.filter((p) => p.url).map((p) => ({ src: p.url!, alt: "Ma tenue" }));
  const restantes = PHOTOS_MAX - d.photos.length;
  // Une photo « à revoir » ne compte pas dans le minimum : il faut la remplacer.
  const aRevoir = d.photos.filter((p) => p.statut === "a_revoir").length;
  const manque = Math.max(0, d.minimum - (d.photos.length - aRevoir));

  function envoyer(fichiers: File[]) {
    setErreur(null);
    startTransition(async () => {
      const erreurs: string[] = [];
      const lot = fichiers.slice(0, Math.max(0, restantes));
      if (fichiers.length > lot.length) erreurs.push(`${PHOTOS_MAX} photos au maximum : ${fichiers.length - lot.length} non envoyée(s).`);
      for (const [i, f] of lot.entries()) {
        setAvancement(`Envoi ${i + 1}/${lot.length}…`);
        const prete = await prepareImage(f, { maxDimension: 1800, quality: 0.82 });
        if ("error" in prete) {
          erreurs.push(prete.error);
          continue;
        }
        const fd = new FormData();
        fd.set("photo", prete.file);
        if (legende.trim()) fd.set("legende", legende);
        const res = await deposerPhotoTenue(token, fd);
        if (res.error) erreurs.push(res.error);
      }
      setAvancement(null);
      setLegende("");
      if (fichierRef.current) fichierRef.current.value = "";
      if (erreurs.length) setErreur(erreurs.join(" "));
      router.refresh();
    });
  }

  const { confirmer, fenetre } = useConfirmation({ etiquette: false });

  async function retirer(id: string) {
    if (!(await confirmer({ titre: "Supprimer cette photo ?", efface: `efface-${id}` }))) return;
    setErreur(null);
    startTransition(async () => {
      const res = await retirerPhotoTenue(token, id);
      if (res.error) setErreur(res.error);
      router.refresh();
    });
  }

  function ecrire() {
    setErreur(null);
    startTransition(async () => {
      const res = await ecrireFigurantTenue(token, message);
      if (res.error) setErreur(res.error);
      else setMessage("");
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-6">
      {fenetre}
      {moodboard.length > 0 && (
        <section className="flex flex-col gap-2" aria-label="Moodboard">
          <h2 className="text-sm font-semibold">Moodboard</h2>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {moodboard.map((m, i) => (
              <div key={m.id} className="relative aspect-square overflow-hidden rounded-lg border border-border bg-ink-raised-2">
                {m.url && <ZoomableImage src={m.url} alt={`Moodboard ${i + 1}`} gallery={galerieMood} index={i} sizes="200px" />}
              </div>
            ))}
          </div>
        </section>
      )}

      <Card className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-semibold">Mes photos</h2>
          <span className="text-xs text-text-muted">
            {d.photos.length} envoyée{d.photos.length > 1 ? "s" : ""} · {d.minimum} minimum
          </span>
          {aRevoir > 0 && (
            <Badge tone="danger">
              {aRevoir} photo{aRevoir > 1 ? "s" : ""} à revoir : lis le commentaire
            </Badge>
          )}
          {manque > 0 ? (
            <Badge tone="yellow">Encore {manque} à envoyer</Badge>
          ) : (
            <Badge tone="turquoise">Minimum atteint, merci !</Badge>
          )}
        </div>

        {d.close ? (
          <p className="text-sm text-text-muted">L&apos;équipe a clos les dépôts : tu ne peux plus ajouter ni retirer de photo.</p>
        ) : restantes > 0 ? (
          <div className="flex flex-col gap-2">
            <label className="flex flex-col gap-1 text-xs font-medium text-text-muted">
              Précision (facultatif, pour les photos que tu vas choisir)
              <Input value={legende} maxLength={300} onChange={(e) => setLegende(e.target.value)} placeholder="Ex. : veste en jean + pantalon noir" />
            </label>
            <input
              ref={fichierRef}
              type="file"
              accept={ACCEPT_IMAGES}
              multiple
              className="hidden"
              onChange={(e) => e.target.files?.length && envoyer(Array.from(e.target.files))}
            />
            <Button type="button" disabled={pending} onClick={() => fichierRef.current?.click()} className="self-start">
              {avancement ?? "📷 Ajouter des photos"}
            </Button>
          </div>
        ) : (
          <p className="text-sm text-text-muted">{PHOTOS_MAX} photos au maximum : retire une photo pour en ajouter une autre.</p>
        )}
        {erreur && <p className="text-sm text-danger">{erreur}</p>}

        {d.photos.length > 0 && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {d.photos.map((p, i) => (
              <div key={p.id} id={`efface-${p.id}`} className="flex flex-col gap-1.5">
                <div className="relative aspect-[3/4] overflow-hidden rounded-lg border border-border bg-ink-raised-2">
                  {p.url && <ZoomableImage src={p.url} alt={`Ma tenue ${i + 1}`} gallery={galerie} index={galerie.findIndex((g) => g.src === p.url)} sizes="240px" />}
                </div>
                <Badge tone={TON[p.statut]} className="self-start">
                  {p.statut === "a_voir" ? "Pas encore regardée" : STATUT_PHOTO_LIBELLE[p.statut]}
                </Badge>
                {p.legende && <p className="text-xs">{p.legende}</p>}
                {p.avis && (
                  <p className={cn("rounded-lg px-2 py-1 text-xs", p.statut === "a_revoir" ? "bg-danger/10 text-danger" : "bg-ink-raised-2")}>
                    {p.avis_par ? `${p.avis_par} : ` : ""}
                    {p.avis}
                  </p>
                )}
                {!d.close && p.statut !== "validee" && (
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => retirer(p.id)}
                    className="self-start rounded-full border border-border-strong px-3 py-1 text-xs font-semibold hover:border-danger hover:text-danger"
                    aria-label={`Retirer ma tenue ${i + 1}`}
                  >
                    Retirer
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold">Échanges avec l&apos;équipe</h2>
        {d.messages.length > 0 ? (
          <ul className="flex flex-col gap-1.5">
            {d.messages.map((m) => (
              <li
                key={m.id}
                className={cn(
                  "max-w-[85%] whitespace-pre-wrap rounded-xl px-3 py-2 text-sm",
                  m.auteur === "figurant" ? "self-end bg-coral/10" : "self-start bg-ink-raised-2"
                )}
              >
                <span className="block text-[11px] font-semibold text-text-muted">
                  {m.auteur === "figurant" ? "Moi" : m.auteur === "costume" ? `${m.nom ?? "Équipe costume"} · costume` : `${m.nom ?? "Équipe casting"} · casting`} ·{" "}
                  {new Date(m.created_at).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                </span>
                {m.corps}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-text-muted">Une question sur une tenue ? Écris ici, l&apos;équipe te répond sur cette page.</p>
        )}
        <Textarea rows={2} value={message} maxLength={2000} onChange={(e) => setMessage(e.target.value)} aria-label="Message à l'équipe" />
        <Button type="button" variant="secondary" disabled={pending || !message.trim()} onClick={ecrire} className="self-start">
          Envoyer
        </Button>
      </Card>
    </div>
  );
}
