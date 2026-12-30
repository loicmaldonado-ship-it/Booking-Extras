"use client";

import { lancerVagueCoches, noterDepartPhoto } from "@/components/ui/effets";
import { AjouterContactsMac } from "@/components/contacts/ajouter-contacts-mac";
import { nomComplet } from "@/lib/noms";
import { useState, useTransition } from "react";
import Link from "@/components/ui/lien";
import Image from "@/components/ui/image";
import { cn } from "@/lib/cn";
import { AddToJourneeBar } from "@/components/bookings/add-to-journee-bar";
import { AddToCastingBar } from "@/components/casting/add-to-casting-bar";
import { Button } from "@/components/ui/button";
import { Modale } from "@/components/ui/modale";
import { ZoomButton } from "@/components/ui/zoomable-image";
import { ContactIcons } from "@/components/ui/contact-icons";
import { PreviewButton } from "@/components/figurants/figurant-preview-modal";
import { RangerDansUneListe } from "@/components/figurants/listes-profils";
import { DemanderDispos } from "@/components/sondages/demander-dispos";
import { useConfirmation } from "@/components/ui/confirmation";
import { retirerDeLaListe } from "@/lib/figurants/listes-actions";
import type { ListeProfils } from "@/lib/figurants/listes-regles";
import type { PhotoType } from "@/lib/figurants/types";
import { toGalleryPhotos, galleryIndexOfUrl } from "@/lib/figurants/photo-labels";

type FigurantCard = {
  id: string;
  prenom: string;
  nom: string;
  ville: string | null;
  age: number | null;
  tailleCm?: number | null;
  // « Moins de 16 ans jusqu'au 11/02/2027 », ou rien.
  moins16?: string | null;
  poidsKg?: number | null;
  telephone?: string | null;
  email?: string | null;
  portraitUrl: string | null;
  photos?: { url: string | null; type: PhotoType }[];
  // Langues, sports, aptitudes en une ligne (voir resumeAptitudes).
  aptitudes?: string | null;
  // « Projet · rôle » des castings où le profil a été envoyé (projets en cours).
  castings?: string[];
};

export function FigurantsTrombiGrid({
  figurants,
  projets,
  canSelectAll = true,
  criteresActifs = false,
  ficheSuffixe = "",
  listes = [],
  listeOuverte = null,
}: {
  figurants: FigurantCard[];
  projets: { id: string; nom: string }[];
  canSelectAll?: boolean;
  criteresActifs?: boolean;
  // Paramètres ajoutés aux liens vers une fiche (filtres de la liste, pour Précédent / Suivant).
  ficheSuffixe?: string;
  // Listes de profils de l'équipe, et celle qui est ouverte dans la page (pour en retirer la sélection).
  listes?: ListeProfils[];
  listeOuverte?: ListeProfils | null;
}) {
  const { confirmer, fenetre } = useConfirmation();
  const [retraitEnCours, demarrerRetrait] = useTransition();
  const [erreurListe, setErreurListe] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // Fenêtre d'action ouverte, avec les profils cochés à ce moment-là (elle garde le résultat affiché après l'envoi).
  const [outil, setOutil] = useState<{ type: "booking" | "casting" | "liste" | "dispos"; ids: string[] } | null>(null);

  // Sort la sélection de la liste ouverte (les fiches ne sont pas touchées).
  async function retirerDeLaListeOuverte() {
    if (!listeOuverte || selected.size === 0) return;
    const ids = Array.from(selected);
    const ok = await confirmer({
      titre: `Retirer ${ids.length} profil${ids.length > 1 ? "s" : ""} de la liste « ${listeOuverte.nom} » ?`,
      detail: "Seul le rangement dans la liste est retiré : les fiches restent dans la Base Profils.",
      bouton: "Oui, retirer de la liste",
      reversible: true,
    });
    if (!ok) return;
    setErreurListe(null);
    demarrerRetrait(async () => {
      const res = await retirerDeLaListe(listeOuverte.id, ids);
      if (res.error) setErreurListe(res.error);
      else setSelected(new Set());
    });
  }
  // Cartes retournées : la photo pivote et montre les infos au dos (sixième série d'animations).
  const [retournees, setRetournees] = useState<Set<string>>(new Set());
  const retourner = (id: string) =>
    setRetournees((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const allSelected = figurants.length > 0 && selected.size === figurants.length;

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    lancerVagueCoches();
    setSelected(allSelected ? new Set() : new Set(figurants.map((f) => f.id)));
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        {canSelectAll && (
          <Button type="button" variant="secondary" onClick={toggleAll} disabled={figurants.length === 0}>
            {allSelected ? "Tout désélectionner" : "Tout sélectionner"}
          </Button>
        )}
        {selected.size > 0 && (
          <>
            <Link
              href={`/figurants/fiches?ids=${Array.from(selected).join(",")}`}
              className="rounded-full border border-border-strong px-4 py-2 text-sm font-medium hover:border-coral/60 hover:text-coral"
            >
              Fiches de renseignements ({selected.size})
            </Link>
            <Button type="button" variant="secondary" onClick={() => setOutil({ type: "booking", ids: Array.from(selected) })}>
              📋 Envoyer en booking ({selected.size})
            </Button>
            <Button type="button" variant="secondary" onClick={() => setOutil({ type: "casting", ids: Array.from(selected) })}>
              🎬 Ajouter au casting ({selected.size})
            </Button>
            <Button type="button" variant="secondary" onClick={() => setOutil({ type: "dispos", ids: Array.from(selected) })}>
              📅 Demander les disponibilités ({selected.size})
            </Button>
            <AjouterContactsMac libelle={`📇 Ajouter à mes contacts (${selected.size})`} demande={() => ({ type: "profils", figurantIds: Array.from(selected) })} />
            <Button type="button" variant="secondary" onClick={() => setOutil({ type: "liste", ids: Array.from(selected) })}>
              ⭐ Ranger dans une liste ({selected.size})
            </Button>
            {listeOuverte && (
              <Button type="button" variant="ghost" disabled={retraitEnCours} onClick={() => void retirerDeLaListeOuverte()}>
                Retirer de « {listeOuverte.nom} » ({selected.size})
              </Button>
            )}
          </>
        )}
      </div>
      {erreurListe && (
        <p role="alert" className="text-sm font-semibold text-text">
          ⚠️ {erreurListe}
        </p>
      )}
      {fenetre}

      {outil && (
        <Modale
          titre={
            outil.type === "booking"
              ? "📋 Envoyer en booking"
              : outil.type === "casting"
                ? "🎬 Ajouter au casting"
                : outil.type === "dispos"
                  ? "📅 Demander les disponibilités"
                  : "⭐ Ranger dans une liste"
          }
          sousTitre={`${outil.ids.length} profil${outil.ids.length > 1 ? "s" : ""}`}
          onClose={() => setOutil(null)}
        >
          {outil.type === "liste" ? (
            <RangerDansUneListe listes={listes} figurantIds={outil.ids} onDone={() => setSelected(new Set())} />
          ) : outil.type === "dispos" ? (
            <DemanderDispos figurantIds={outil.ids} projets={projets} onDone={() => setSelected(new Set())} />
          ) : outil.type === "booking" ? (
            <AddToJourneeBar figurantIds={outil.ids} projets={projets} onDone={() => setSelected(new Set())} />
          ) : (
            <AddToCastingBar figurantIds={outil.ids} projets={projets} onDone={() => setSelected(new Set())} />
          )}
        </Modale>
      )}

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {figurants.map((f, i) => (
          <div
            key={f.id}
            data-envol={f.id}
            className={cn(
              "carte-survol relative flex flex-col items-center gap-2 rounded-xl border p-3 text-center transition-colors",
              selected.has(f.id)
                ? "border-coral bg-coral/10"
                : "border-border bg-ink-raised hover:border-coral/60"
            )}
          >
            <input
              type="checkbox"
              aria-label={`Sélectionner ${nomComplet(f)}`}
              checked={selected.has(f.id)}
              onChange={() => toggle(f.id)}
              className="absolute left-2 top-2 z-10 h-4 w-4 rounded border-border accent-coral"
            />
            <div className="flex w-full flex-col items-center gap-2">
              <div className="carte-pivot-scene relative aspect-square w-full rounded-lg">
                <div className="carte-pivot rounded-lg" data-retournee={retournees.has(f.id)}>
                <div className="face bg-ink-raised-2" inert={retournees.has(f.id)}>
                <Link href={`/figurants/${f.id}${ficheSuffixe}`} onClick={() => noterDepartPhoto(f.id)} aria-label={`Voir le profil de ${nomComplet(f)}`} className="absolute inset-0">
                {f.portraitUrl && (
                  <Image
                    src={f.portraitUrl}
                    alt=""
                    fill
                    sizes="(min-width: 1024px) 16vw, (min-width: 768px) 25vw, (min-width: 640px) 33vw, 50vw"
                    className="object-cover"
                  />
                )}
                </Link>
                {f.portraitUrl && (() => {
                  const gallery = toGalleryPhotos(f.photos);
                  return <ZoomButton src={f.portraitUrl!} gallery={gallery} index={galleryIndexOfUrl(gallery, f.portraitUrl)} />;
                })()}
                  <button
                    type="button"
                    onClick={() => retourner(f.id)}
                    aria-label={`Retourner la carte de ${nomComplet(f)} pour lire ses infos`}
                    className="absolute bottom-1.5 right-1.5 rounded-full border border-border-strong bg-ink py-0.5 pl-2 pr-2 text-[11px] font-semibold text-text hover:border-text max-sm:py-1.5 max-sm:text-xs"
                  >
                    🔄 Infos
                  </button>
                </div>
                <div className="face face-dos flex flex-col gap-1 border-2 border-border-strong bg-ink p-2 pt-8 text-left" inert={!retournees.has(f.id)}>
                  <p className="text-sm font-semibold leading-tight">{nomComplet(f)}</p>
                  <dl className="grid grid-cols-[auto_1fr] gap-x-2 text-xs">
                    <dt className="text-text-muted">Âge</dt><dd>{f.age != null ? `${f.age} ans` : "—"}</dd>
                    <dt className="text-text-muted">Taille</dt><dd>{f.tailleCm ? `${f.tailleCm} cm` : "—"}</dd>
                    <dt className="text-text-muted">Poids</dt><dd>{f.poidsKg ? `${f.poidsKg} kg` : "—"}</dd>
                    <dt className="text-text-muted">Ville</dt><dd className="truncate">{f.ville ?? "—"}</dd>
                  </dl>
                  <div className="min-h-0 flex-1 overflow-y-auto text-xs">
                    {f.aptitudes && <p>{f.aptitudes}</p>}
                    {f.castings && f.castings.length > 0 && <p className="mt-1 font-medium">🎬 {f.castings.join(", ")}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => retourner(f.id)}
                    aria-label={`Revenir à la photo de ${nomComplet(f)}`}
                    className="self-end rounded-full border border-border-strong bg-ink py-0.5 pl-2 pr-2 text-[11px] font-semibold text-text hover:border-text max-sm:py-1.5 max-sm:text-xs"
                  >
                    🔄 Photo
                  </button>
                </div>
                </div>
              </div>
              <Link href={`/figurants/${f.id}${ficheSuffixe}`} onClick={() => noterDepartPhoto(f.id)} className="flex flex-col items-center gap-2">
                <div className="text-sm font-medium">{nomComplet(f)}</div>
                <div className="text-xs text-text-muted">{[f.age != null ? `${f.age} ans` : null, f.tailleCm ? `${f.tailleCm} cm` : null, f.poidsKg ? `${f.poidsKg} kg` : null, f.ville].filter(Boolean).join(" · ") || "—"}</div>
                {f.moins16 && <span className="rounded-full border-2 border-text bg-ink px-2 py-0.5 text-[11px] font-bold text-text">⚠️ {f.moins16}</span>}
                {f.aptitudes && <div className="line-clamp-2 text-xs text-text">{f.aptitudes}</div>}
                {f.castings && f.castings.length > 0 && (
                  <div className="line-clamp-2 text-xs font-medium text-text" title={f.castings.join("\n")}>
                    🎬 Envoyé·e dans {f.castings.join(", ")}
                  </div>
                )}
              </Link>
            </div>
            <ContactIcons telephone={f.telephone} email={f.email} />
            <PreviewButton
              items={figurants}
              index={i}
              ficheSuffixe={ficheSuffixe}
              className="absolute right-2 top-2 z-10 flex h-6 w-6 max-sm:h-9 max-sm:w-9 max-sm:text-base items-center justify-center rounded-full bg-ink/80 text-xs hover:bg-ink"
            />
          </div>
        ))}
        {figurants.length === 0 && (
          <p className="col-span-full py-10 text-center text-text-muted">{criteresActifs ? "Aucun profil ne correspond à ces critères." : "Aucun profil pour l'instant."}</p>
        )}
      </div>
    </div>
  );
}
