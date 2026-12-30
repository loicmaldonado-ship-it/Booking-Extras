"use client";

import { useConfirmation } from "@/components/ui/confirmation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Card, Badge } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/field";
import { Modale } from "@/components/ui/modale";
import { ZoomableImage } from "@/components/ui/zoomable-image";
import { PartageCard } from "@/components/partage/partage-card";
import { SuiviTenues, type ActionsSuivi } from "@/components/tenues/suivi-tenues";
import type { Row } from "@/components/bookings/bookings-table";
import { ACCEPT_IMAGES, prepareImage } from "@/lib/media/compress-image";
import { formatDateLong } from "@/lib/format-date";
import { nomComplet, trierParNom } from "@/lib/noms";
import {
  ajouterImageMoodboard,
  avisPhotoEquipe,
  cloreDemande,
  demanderTenues,
  ecrireEquipe,
  getTenuesJournee,
  retirerImageMoodboard,
} from "@/lib/tenues/actions";
import { ETAT_LIBELLE, ETAT_TON, MINIMUM_DEFAUT, consigneDefaut, etatDemande, type DemandeTenue, type ImageMoodboard } from "@/lib/tenues/types";
import { Squelette } from "@/components/ui/squelette";

// Onglet 🧥 Tenues d'une journée : moodboard, lien de l'équipe costume, demande aux personnes bookées, suivi.
// Chargé à l'ouverture de l'onglet (rien de plus à la page Bookings tant qu'on ne s'en sert pas).

const EXCLUS = new Set(["annulé", "indisponible", "a_rebooker", "a_annuler"]);
const PAQUET_ENVOI = 25;

export function TenuesJournee({
  projetId,
  date,
  rows,
  lienCostume,
  publicOrigin,
}: {
  projetId: string;
  date: string;
  rows: Row[];
  lienCostume: string | null;
  publicOrigin: string;
}) {
  const [demandes, setDemandes] = useState<DemandeTenue[] | null>(null);
  const [images, setImages] = useState<ImageMoodboard[]>([]);
  const [erreurChargement, setErreurChargement] = useState<string | null>(null);

  const charger = useCallback(() => {
    getTenuesJournee(projetId, date)
      .then((res) => {
        if ("error" in res) setErreurChargement(res.error);
        else {
          setErreurChargement(null);
          setDemandes(res.demandes);
          setImages(res.moodboard);
        }
      })
      .catch(() => setErreurChargement("Chargement impossible. Actualise la page."));
  }, [projetId, date]);

  useEffect(() => {
    charger();
  }, [charger]);

  const actions: ActionsSuivi = useMemo(
    () => ({ avis: avisPhotoEquipe, ecrire: ecrireEquipe, clore: cloreDemande, apres: charger }),
    [charger]
  );

  return (
    <div className="flex flex-col gap-4">
      {erreurChargement && <p className="text-sm text-danger">{erreurChargement}</p>}

      <Card className="flex flex-col gap-3">
        <div>
          <h2 className="text-sm font-semibold">Moodboard</h2>
          <p className="text-xs text-text-muted">
            Images d&apos;ambiance montrées sur la page de dépôt de chaque personne. « Ce jour » : seulement pour le {formatDateLong(date)} ;
            « Tout le projet » : pour toutes les journées.
          </p>
        </div>
        {demandes === null ? (
          <Squelette n={3} />
        ) : (
          <Moodboard projetId={projetId} date={date} images={images} apres={charger} />
        )}
      </Card>

      <PartageCard
        projetId={projetId}
        type="tenues"
        label="Lien de l'équipe costume"
        description="Sans compte : l'équipe costume voit les propositions de toutes les journées, valide les photos, met un avertissement « à revoir » et écrit aux personnes."
        token={lienCostume}
        publicBaseUrl={`${publicOrigin}/partage/tenues`}
      />

      <Card className="flex flex-col gap-3">
        <div>
          <h2 className="text-sm font-semibold">Demander des propositions de tenues</h2>
          <p className="text-xs text-text-muted">
            Chaque personne reçoit un message (mail + espace perso) avec son lien personnel : elle y voit le moodboard et dépose ses photos.
          </p>
        </div>
        {demandes === null ? (
          <Squelette n={3} />
        ) : (
          <Demander projetId={projetId} date={date} rows={rows} demandes={demandes} apres={charger} />
        )}
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold">Suivi des propositions</h2>
        {demandes === null ? (
          <Squelette n={3} />
        ) : (
          <SuiviTenues demandes={demandes} actions={actions} vide="Personne n'a encore reçu de demande pour cette journée." />
        )}
      </Card>
    </div>
  );
}

function Moodboard({ projetId, date, images, apres }: { projetId: string; date: string; images: ImageMoodboard[]; apres: () => void }) {
  const [pending, startTransition] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  const [avancement, setAvancement] = useState<string | null>(null);
  const [portee, setPortee] = useState<"jour" | "projet">("jour");
  const fichierRef = useRef<HTMLInputElement>(null);
  const galerie = images.filter((i) => i.url).map((i) => ({ src: i.url!, alt: "Moodboard" }));

  function envoyer(fichiers: File[]) {
    setErreur(null);
    startTransition(async () => {
      const erreurs: string[] = [];
      for (const [i, f] of fichiers.entries()) {
        setAvancement(`Envoi ${i + 1}/${fichiers.length}…`);
        const prete = await prepareImage(f, { maxDimension: 2000, quality: 0.85 });
        if ("error" in prete) {
          erreurs.push(`${f.name} : ${prete.error}`);
          continue;
        }
        const fd = new FormData();
        fd.set("image", prete.file);
        const res = await ajouterImageMoodboard(projetId, portee === "jour" ? date : null, fd);
        if (res.error) erreurs.push(`${f.name} : ${res.error}`);
      }
      setAvancement(null);
      if (erreurs.length) setErreur(erreurs.join(" · "));
      if (fichierRef.current) fichierRef.current.value = "";
      apres();
    });
  }

  const { confirmer, fenetre } = useConfirmation();

  async function retirer(id: string) {
    if (!(await confirmer({ titre: "Supprimer cette image du moodboard ?", efface: `efface-${id}` }))) return;
    setErreur(null);
    startTransition(async () => {
      const res = await retirerImageMoodboard(id);
      if (res.error) setErreur(res.error);
      apres();
    });
  }

  return (
    <div className="flex flex-col gap-3">
      {fenetre}
      {images.length > 0 ? (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-8">
          {images.map((img, i) => (
            <div key={img.id} id={`efface-${img.id}`} className="flex flex-col gap-1">
              <div className="relative aspect-square overflow-hidden rounded-lg border border-border bg-ink-raised-2">
                {img.url && <ZoomableImage src={img.url} alt={`Moodboard ${i + 1}`} gallery={galerie} index={i} sizes="160px" />}
              </div>
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] text-text-muted">{img.date ? "Ce jour" : "Tout le projet"}</span>
                <button
                  type="button"
                  onClick={() => retirer(img.id)}
                  disabled={pending}
                  className="rounded-full border border-border-strong px-2 py-0.5 text-[10px] font-semibold hover:border-danger hover:text-danger"
                  aria-label={`Retirer l'image ${i + 1} du moodboard`}
                >
                  Retirer
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-text-muted">Aucune image pour l&apos;instant.</p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1" role="group" aria-label="Valable pour">
          {(["jour", "projet"] as const).map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={portee === p}
              onClick={() => setPortee(p)}
              className={
                portee === p
                  ? "rounded-full border border-coral bg-coral px-3 py-1 text-xs font-semibold text-ink"
                  : "rounded-full border border-border-strong px-3 py-1 text-xs font-semibold hover:border-text"
              }
            >
              {p === "jour" ? "Ce jour" : "Tout le projet"}
            </button>
          ))}
        </div>
        <input
          ref={fichierRef}
          type="file"
          accept={ACCEPT_IMAGES}
          multiple
          className="hidden"
          onChange={(e) => e.target.files?.length && envoyer(Array.from(e.target.files))}
        />
        <Button type="button" variant="secondary" className="px-4 py-1.5 text-xs" disabled={pending} onClick={() => fichierRef.current?.click()}>
          {avancement ?? "Ajouter des images"}
        </Button>
      </div>
      {erreur && <p className="text-sm text-danger">{erreur}</p>}
    </div>
  );
}

function Demander({
  projetId,
  date,
  rows,
  demandes,
  apres,
}: {
  projetId: string;
  date: string;
  rows: Row[];
  demandes: DemandeTenue[];
  apres: () => void;
}) {
  const personnes = useMemo(
    () => trierParNom(rows.filter((r) => r.figurant_id && r.figurants && !EXCLUS.has(r.statut)), (r) => r.figurants),
    [rows]
  );
  const demandeParFigurant = useMemo(() => new Map(demandes.map((d) => [d.figurant_id, d])), [demandes]);
  const [choix, setChoix] = useState<Set<string>>(new Set());
  const [minimum, setMinimum] = useState(MINIMUM_DEFAUT);
  const [consigne, setConsigne] = useState(consigneDefaut());
  const [confirmer, setConfirmer] = useState(false);
  const [pending, startTransition] = useTransition();
  const [avancement, setAvancement] = useState<string | null>(null);
  const [bilan, setBilan] = useState<{ envoyes: number; sansEmail: number; echecs: string[] } | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const choisies = personnes.filter((p) => choix.has(p.id));
  const sansDemande = personnes.filter((p) => !demandeParFigurant.has(p.figurant_id!));

  function basculer(id: string) {
    setChoix((prev) => {
      const s = new Set(prev);
      if (s.has(id)) s.delete(id);
      else s.add(id);
      return s;
    });
  }

  function changerMinimum(v: number) {
    const n = Math.min(10, Math.max(1, Math.round(v) || 1));
    // Consigne pas encore retouchée : le nombre suit.
    if (consigne === consigneDefaut(minimum)) setConsigne(consigneDefaut(n));
    setMinimum(n);
  }

  function envoyer() {
    setErreur(null);
    setBilan(null);
    startTransition(async () => {
      const ids = choisies.map((p) => p.id);
      const total = { envoyes: 0, sansEmail: 0, echecs: [] as string[] };
      for (let i = 0; i < ids.length; i += PAQUET_ENVOI) {
        setAvancement(`Envoi ${Math.min(i + PAQUET_ENVOI, ids.length)}/${ids.length}…`);
        const res = await demanderTenues(projetId, date, ids.slice(i, i + PAQUET_ENVOI), consigne, minimum);
        if (res.error) {
          setErreur(res.error);
          break;
        }
        total.envoyes += res.envoyes;
        total.sansEmail += res.sansEmail;
        total.echecs.push(...res.echecs);
      }
      setAvancement(null);
      setBilan(total);
      setConfirmer(false);
      setChoix(new Set());
      apres();
    });
  }

  if (personnes.length === 0) return <p className="text-sm text-text-muted">Personne de booké sur cette journée.</p>;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="ghost" className="px-3 py-1 text-xs" onClick={() => setChoix(new Set(sansDemande.map((p) => p.id)))}>
          Choisir les personnes sans demande ({sansDemande.length})
        </Button>
        <Button type="button" variant="ghost" className="px-3 py-1 text-xs" onClick={() => setChoix(new Set(personnes.map((p) => p.id)))}>
          Tout le monde ({personnes.length})
        </Button>
        {choix.size > 0 && (
          <Button type="button" variant="ghost" className="px-3 py-1 text-xs" onClick={() => setChoix(new Set())}>
            Vider la sélection
          </Button>
        )}
      </div>
      <ul className="grid max-h-72 grid-cols-1 gap-1 overflow-y-auto rounded-lg border border-border p-2 sm:grid-cols-2 lg:grid-cols-3">
        {personnes.map((p) => {
          const d = demandeParFigurant.get(p.figurant_id!);
          const etat = d ? etatDemande(d) : null;
          return (
            <li key={p.id}>
              <label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-sm hover:bg-ink-raised-2">
                <input type="checkbox" checked={choix.has(p.id)} onChange={() => basculer(p.id)} />
                <span className="min-w-0 flex-1 truncate">{nomComplet(p.figurants!)}</span>
                {etat ? (
                  <Badge tone={ETAT_TON[etat]} className="px-2 py-0.5 text-[10px]">
                    {ETAT_LIBELLE[etat]}
                  </Badge>
                ) : (
                  !p.figurants?.email && <span className="text-[10px] text-text-muted">sans email</span>
                )}
              </label>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs font-medium text-text-muted">
          Photos minimum
          <Input
            type="number"
            min={1}
            max={10}
            value={minimum}
            onChange={(e) => changerMinimum(Number(e.target.value))}
            className="w-20"
          />
        </label>
      </div>
      <label className="flex flex-col gap-1 text-xs font-medium text-text-muted">
        Message (précédé de « Bonjour Prénom, », suivi du lien personnel et de ta signature)
        <Textarea rows={3} data-requis value={consigne} maxLength={2000} onChange={(e) => setConsigne(e.target.value)} />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" disabled={pending || choisies.length === 0 || !consigne.trim()} onClick={() => setConfirmer(true)}>
          Envoyer la demande à {choisies.length} personne{choisies.length > 1 ? "s" : ""}
        </Button>
      </div>
      {erreur && <p className="text-sm text-danger">{erreur}</p>}
      {bilan && (
        <div className="rounded-lg border border-border-strong px-3 py-2 text-sm">
          <p>
            ✅ {bilan.envoyes} envoyée{bilan.envoyes > 1 ? "s" : ""} par mail
            {bilan.sansEmail > 0 && ` · ${bilan.sansEmail} sans email (message visible dans l'espace perso seulement)`}
          </p>
          {bilan.echecs.length > 0 && (
            <ul className="mt-1 list-disc pl-5 text-danger">
              {bilan.echecs.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
          <button type="button" onClick={() => setBilan(null)} className="mt-1 text-xs underline">
            Fermer
          </button>
        </div>
      )}

      {confirmer && (
        <Modale
          titre={`Envoyer la demande de tenues à ${choisies.length} personne${choisies.length > 1 ? "s" : ""} ?`}
          sousTitre={`Journée du ${formatDateLong(date)} · ${minimum} photo${minimum > 1 ? "s" : ""} minimum`}
          onClose={() => setConfirmer(false)}
          bloquee={pending}
        >
          <p className="text-sm">
            Un message part à chacune (mail + espace perso) avec son lien personnel. Les personnes déjà sollicitées gardent leur lien et
            leurs photos : la demande est rouverte et le message renvoyé.
          </p>
          <ul className="max-h-48 overflow-y-auto rounded-lg border border-border p-2 text-sm">
            {choisies.map((p) => (
              <li key={p.id}>
                {nomComplet(p.figurants!)}
                {demandeParFigurant.has(p.figurant_id!) && <span className="text-xs text-text-muted"> · déjà sollicité·e</span>}
                {!p.figurants?.email && <span className="text-xs text-text-muted"> · sans email</span>}
              </li>
            ))}
          </ul>
          <div className="whitespace-pre-wrap rounded-lg bg-ink-raised-2 px-3 py-2 text-xs">{`Bonjour Prénom,\n\n${consigne}\n\nDépose tes photos ici (moodboard sur la même page) : [lien personnel]`}</div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" disabled={pending} onClick={envoyer}>
              {avancement ?? "Confirmer l'envoi"}
            </Button>
            <Button type="button" variant="ghost" disabled={pending} onClick={() => setConfirmer(false)}>
              Annuler
            </Button>
          </div>
        </Modale>
      )}
    </div>
  );
}
