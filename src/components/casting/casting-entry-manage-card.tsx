"use client";

import { dateLimiteEffective } from "@/lib/casting/date-limite";
import { useConfirmation } from "@/components/ui/confirmation";
import { CreneauPresentiel } from "@/components/casting/creneau-presentiel";
import { jourCourt } from "@/lib/casting-presentiel/jour-court";
import type { PresentielAssignment, PresentielJourneeAvecCreneaux } from "@/lib/casting-presentiel/journees";
import { AssistantAgentBouton } from "@/components/agents/assistant-agent-bouton";
import { SelectMenu } from "@/components/ui/menu-choix";
import { nomComplet } from "@/lib/noms";
import { useEffect, useRef, useState, useTransition } from "react";
import Image from "@/components/ui/image";
import { Button, ButtonLink } from "@/components/ui/button";
import { BoutonGalerie, ZoomButton, type GalleryPhoto } from "@/components/ui/zoomable-image";
import { CaseSelection } from "@/components/ui/case-selection";
import { ContactIcons } from "@/components/ui/contact-icons";
import { AgentNomInput } from "@/components/agents/agent-nom-input";
import { EntryNotesField } from "@/components/casting/entry-notes-field";
import { PreviewButton, type PreviewItem } from "@/components/figurants/figurant-preview-modal";
import { FigurantEditModal } from "@/components/figurants/figurant-edit-modal";
import { ACCEPT_IMAGES, prepareImage } from "@/lib/media/compress-image";
import { envoyerVideo, declencherAllegement, formatTaille, formatRestant, type Progression } from "@/lib/media/upload-video";
import { cn } from "@/lib/cn";
import { AVIS_LIBELLES, type AvisReel } from "@/lib/casting/avis";
import { LIBELLE_PHOTO_SUPPLEMENTAIRE, repartirPhotos } from "@/lib/casting/photos-profil";
import {
  deleteCastingEntry,
  deplacerCastingEntry,
  listCastingRolesForProjet,
  deleteCastingPhoto,
  addCastingPhoto,
  removeCastingVideo,
  createStaffCastingVideoSlot,
  addCastingVideo,
  updateCastingVideoLabel,
  setCastingVideoPosition,
  updateCastingEntryStatut,
  updateCastingEntryMode,
  updateCastingEntryNotes,
  updateCastingEntryVisiblePartage,
  choisirVignetteCasting,
  ajouterPhotoCarteCasting,
  listerPhotosReprenables,
  reprendrePhotoPourRole,
  type GroupePhotosReprenables,
} from "@/lib/casting/actions";
import { Modale } from "@/components/ui/modale";
import { EnvoyerMedias } from "@/components/casting/envoyer-medias";
import type { PhotoVignette } from "@/lib/casting/vignette";
import { updateFigurantAgent } from "@/lib/figurants/actions";
import { MenuStatut } from "@/components/ui/menu-statut";
import type { BookingStatut } from "@/lib/bookings/types";
import { CASTING_MODE_LABELS, CASTING_STATUTS, castingStatutTone, type CastingEntry, type CastingMode } from "@/lib/casting/types";
import type { CastingEntryPhoto } from "@/lib/casting/data";
import { formatDateLong, formatDayMonth } from "@/lib/format-date";
import { selftapeEnvoyee } from "@/lib/casting/rangement";
import { AlerteHomonyme } from "@/components/casting/alerte-homonyme";
import type { Homonymes } from "@/lib/casting/homonymes";

function PhotoUploadSlot({ entryId, label }: { entryId: string; label: string }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  function upload(file: File) {
    setError(null);
    startTransition(async () => {
      const prepare = await prepareImage(file);
      if ("error" in prepare) {
        setError(prepare.error);
        return;
      }
      const fd = new FormData();
      fd.set("photo", prepare.file);
      const result = await addCastingPhoto(entryId, label, fd);
      if (result?.error) setError(result.error);
    });
  }

  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        aria-label={`Choisir une photo : ${label}`}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const file = e.dataTransfer.files?.[0];
          if (file) upload(file);
        }}
        disabled={pending}
        className={cn(
          "flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed text-xs text-text-muted transition-colors disabled:opacity-60",
          dragOver ? "zone-depot zone-depot-active border-coral bg-coral/10" : "zone-depot border-border bg-ink-raised-2 hover:border-coral/60"
        )}
      >
        <span className="text-lg">+</span>
        {pending ? "Envoi..." : "Ajouter"}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT_IMAGES}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) upload(file);
          e.target.value = "";
        }}
      />
      <span className="text-center text-[11px] text-text-muted">{label}</span>
      <ReprisePhoto entryId={entryId} label={label} titreBouton="📂 Depuis son profil" />
      {error && <span className="text-center text-[10px] text-danger">{error}</span>}
    </div>
  );
}

// Ajout libre : une ou plusieurs photos de l'ordinateur sur ce profil, sans passer par une case du rôle (cases déjà
// remplies, rôle sans libellé…). Chaque photo est réduite avant l'envoi ; un échec n'arrête pas les suivantes.
// Exportée pour la fiche rapide de la vue globale (16/12/2026) : `onAjout` la recharge après chaque photo ajoutée.
export function AjoutPhotoLibre({ entryId, onAjout }: { entryId: string; onAjout?: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();
  const [dragOver, setDragOver] = useState(false);
  const [message, setMessage] = useState<{ texte: string; erreur: boolean } | null>(null);

  function ajouter(liste: FileList | File[]) {
    const fichiers = Array.from(liste);
    if (fichiers.length === 0) return;
    setMessage(null);
    startTransition(async () => {
      const erreurs: string[] = [];
      let ok = 0;
      for (const fichier of fichiers) {
        const prepare = await prepareImage(fichier);
        if ("error" in prepare) {
          erreurs.push(`${fichier.name} : ${prepare.error}`);
          continue;
        }
        const fd = new FormData();
        fd.set("photo", prepare.file);
        const res = await addCastingPhoto(entryId, LIBELLE_PHOTO_SUPPLEMENTAIRE, fd);
        if (res?.error) erreurs.push(`${fichier.name} : ${res.error}`);
        else ok += 1;
      }
      if (ok > 0) onAjout?.();
      setMessage(
        erreurs.length > 0
          ? { texte: `${ok} photo${ok > 1 ? "s" : ""} ajoutée${ok > 1 ? "s" : ""}. Échec : ${erreurs.join(" ; ")}`, erreur: true }
          : { texte: `${ok} photo${ok > 1 ? "s" : ""} ajoutée${ok > 1 ? "s" : ""}.`, erreur: false }
      );
    });
  }

  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        disabled={pending}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          ajouter(e.dataTransfer.files);
        }}
        className={cn(
          "rounded-full border-2 px-3 py-1.5 text-sm font-semibold transition-colors disabled:opacity-60",
          dragOver ? "zone-depot zone-depot-active border-coral bg-coral/10" : "zone-depot border-border-strong hover:border-coral"
        )}
      >
        {pending ? "Envoi des photos…" : "＋ Ajouter des photos depuis mon ordinateur"}
      </button>
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={ACCEPT_IMAGES}
        aria-label="Ajouter des photos à ce profil"
        className="hidden"
        onChange={(e) => {
          if (e.target.files) ajouter(e.target.files);
          e.target.value = "";
        }}
      />
      {message && (
        <span role={message.erreur ? "alert" : "status"} className={cn("text-xs", message.erreur ? "text-danger" : "text-text-muted")}>
          {message.texte}
        </span>
      )}
    </div>
  );
}

// Reprendre une photo existante de la personne — de son profil ou d'une de ses
// candidatures — comme photo envoyée pour ce rôle, sans qu'elle ait à la renvoyer.
function ReprisePhoto({ entryId, label, titreBouton }: { entryId: string; label: string; titreBouton: string }) {
  const [ouvert, setOuvert] = useState(false);
  const [groupes, setGroupes] = useState<GroupePhotosReprenables[] | null>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function ouvrir() {
    setOuvert(true);
    setError(null);
    setGroupes(null);
    startTransition(async () => {
      const res = await listerPhotosReprenables(entryId);
      if (res.error) setError(res.error);
      else setGroupes(res.groupes ?? []);
    });
  }

  function reprendre(photoId: string) {
    setError(null);
    startTransition(async () => {
      const res = await reprendrePhotoPourRole(entryId, photoId, label);
      if (res.error) {
        setError(res.error);
        return;
      }
      setOuvert(false);
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={ouvrir}
        className="rounded-full border-2 border-border-strong px-2.5 py-1 text-[11px] font-semibold text-text hover:border-coral"
      >
        {titreBouton}
      </button>
      {ouvert && (
        <Modale
          titre={`📂 Reprendre une photo — ${label}`}
          sousTitre="Choisis une photo déjà sur son profil ou dans une de ses candidatures : elle devient une photo envoyée pour ce rôle."
          onClose={() => setOuvert(false)}
          bloquee={pending}
          large
        >
          {error && <p className="text-sm text-danger">{error}</p>}
          {groupes === null && !error && <p className="text-sm text-text-muted">Recherche de ses photos…</p>}
          {groupes !== null && groupes.length === 0 && (
            <p className="text-sm text-text-muted">Aucune autre photo disponible sur son profil ni dans ses candidatures.</p>
          )}
          {(groupes ?? []).map((g) => (
            <div key={g.titre} className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold">{g.titre}</h3>
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
                {g.photos.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    disabled={pending}
                    onClick={() => reprendre(p.id)}
                    className="flex flex-col gap-1 text-left disabled:opacity-60"
                  >
                    <div className="relative aspect-square w-full overflow-hidden rounded-lg border-2 border-transparent bg-ink-raised-2 hover:border-coral/60">
                      <Image src={p.url} alt={p.label} fill sizes="150px" className="object-cover" />
                    </div>
                    <span className="text-center text-[11px] text-text-muted">{p.label}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </Modale>
      )}
    </>
  );
}

function ExistingPhoto({
  photo,
  gallery,
  index,
  onEnvoyer,
}: {
  photo: CastingEntryPhoto;
  gallery: GalleryPhoto[];
  index: number;
  onEnvoyer?: () => void;
}) {
  const [pending, startTransition] = useTransition();

  const { confirmer, fenetre } = useConfirmation();

  async function remove() {
    if (!(await confirmer({ titre: "Supprimer cette photo ?" }))) return;
    startTransition(async () => {
      const res = await deleteCastingPhoto(photo.id);
      if (res?.error) alert(res.error);
    });
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="relative aspect-square w-full overflow-hidden rounded-lg bg-ink-raised-2">
        <Image src={photo.url} alt={photo.label} fill sizes="33vw" className="object-cover" />
        <ZoomButton src={photo.url} alt={photo.label} gallery={gallery} index={index} />
        <button
          type="button"
          disabled={pending}
          onClick={remove}
          className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-ink/80 text-sm text-text hover:bg-danger hover:text-ink disabled:opacity-60"
          title="Retirer cette photo"
        >
          ×
        </button>
        {fenetre}
      </div>
      <span className="text-center text-[11px] text-text-muted">{photo.label}</span>
      {onEnvoyer && (
        <button
          type="button"
          onClick={onEnvoyer}
          title="Envoyer cette photo vers une autre carte (autre rôle ou autre profil)"
          className="self-center rounded-full border border-border-strong px-2 py-0.5 text-[11px] font-medium text-text hover:border-text"
        >
          ↪ Envoyer ailleurs
        </button>
      )}
    </div>
  );
}

function VideoWithRemove({
  entryId,
  url,
  path,
  label,
  position,
  onEnvoyer,
}: {
  entryId: string;
  url: string;
  path: string;
  label: string;
  position: number;
  onEnvoyer: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [renamePending, startRenameTransition] = useTransition();
  const [positionPending, startPositionTransition] = useTransition();

  const { confirmer, fenetre } = useConfirmation();

  async function remove() {
    if (!(await confirmer({ titre: "Supprimer cette vidéo ?", detail: "Elle est effacée de la selftape de ce profil." }))) return;
    startTransition(async () => {
      await removeCastingVideo(entryId, path);
    });
  }

  function rename(value: string) {
    if (value.trim() === label) return;
    startRenameTransition(async () => {
      await updateCastingVideoLabel(entryId, path, value);
    });
  }

  function changePosition(value: string) {
    const n = Number(value);
    if (!Number.isFinite(n) || n === position) return;
    startPositionTransition(async () => {
      await setCastingVideoPosition(entryId, path, n);
    });
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-1.5">
        <input
          key={position}
          type="number"
          min={1}
          disabled={positionPending}
          defaultValue={position}
          onBlur={(e) => changePosition(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          title="N° d'ordre — change ce chiffre pour déplacer la vidéo"
          className="w-10 shrink-0 rounded-lg border border-border bg-ink px-1 py-1 text-center text-xs font-semibold outline-none focus:border-coral disabled:opacity-50"
        />
        <input
          key={label}
          defaultValue={label}
          disabled={renamePending}
          onBlur={(e) => rename(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          placeholder="Nom de la vidéo"
          title="Clique pour renommer la vidéo (Entrée pour valider)"
          aria-label="Nom de la vidéo (modifiable)"
          className="w-full rounded-lg border border-border-strong bg-ink px-1.5 py-0.5 text-xs font-medium text-text outline-none hover:border-text focus:border-coral focus:bg-ink-raised-2 disabled:opacity-60"
        />
      </div>
      <video controls preload="metadata" className="w-full rounded-lg bg-black">
        <source src={url} />
      </video>
      <div className="flex flex-wrap gap-1.5">
        <Button type="button" variant="secondary" taille="petit" onClick={onEnvoyer} title="Envoyer cette vidéo vers une autre carte (autre rôle ou autre profil)">
          ↪ Envoyer ailleurs
        </Button>
        <Button type="button" variant="ghost" taille="petit" disabled={pending} onClick={remove}>
          Retirer cette vidéo
        </Button>
      </div>
      {fenetre}
    </div>
  );
}

type EnvoiVideo = {
  id: string;
  file: File;
  label: string;
  statut: "attente" | "envoi" | "ok" | "erreur";
  progression: Progression | null;
  erreur: string | null;
};

// Choisir ou glisser une ou plusieurs vidéos : elles partent tout de suite,
// telles quelles, l'une après l'autre (dans l'ordre choisi, toute la
// connexion pour la vidéo en cours), avec sa barre de progression, et
// s'ajoutent au profil toutes seules en arrivant. Le nom, c'est celui du
// fichier : il se change ensuite sur la vidéo.
const ENVOIS_SIMULTANES = 1;

// Exportée pour la fiche rapide de la vue globale (16/12/2026) : `onAjout` la recharge après chaque vidéo arrivée.
export function AddVideoButton({ entryId, onAjout }: { entryId: string; onAjout?: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [envois, setEnvois] = useState<EnvoiVideo[]>([]);
  const [dragOver, setDragOver] = useState(false);
  // Envois en cours (pour les annuler) et file d'attente, lus en direct : le
  // state React arrive trop tard pour décider qui part.
  const controllers = useRef(new Map<string, AbortController>());
  const file = useRef<EnvoiVideo[]>([]);

  function maj(id: string, patch: Partial<EnvoiVideo>) {
    setEnvois((l) => l.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  }

  async function lancer(item: EnvoiVideo) {
    const controller = new AbortController();
    controllers.current.set(item.id, controller);
    maj(item.id, { statut: "envoi", erreur: null, progression: { pct: 0, restant: null, essai: 1 } });
    try {
      const path = await envoyerVideo({
        file: item.file,
        signal: controller.signal,
        onProgress: (progression) => maj(item.id, { progression }),
        createSlot: () => createStaffCastingVideoSlot(entryId),
        logContext: { source: "equipe", entryId },
      });
      const res = await addCastingVideo(entryId, path, item.label);
      if (res?.error) throw new Error(res.error);
      declencherAllegement(path);
      maj(item.id, { statut: "ok", progression: { pct: 100, restant: 0, essai: 1 } });
      onAjout?.();
      setTimeout(() => setEnvois((l) => l.filter((e) => e.id !== item.id)), 2500);
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") {
        setEnvois((l) => l.filter((x) => x.id !== item.id));
      } else {
        maj(item.id, { statut: "erreur", erreur: e instanceof Error ? e.message : "Échec de l'envoi." });
      }
    } finally {
      controllers.current.delete(item.id);
      demarrerSuivants();
    }
  }

  // Lance les envois en attente tant qu'il reste de la place.
  function demarrerSuivants() {
    while (controllers.current.size < ENVOIS_SIMULTANES && file.current.length > 0) {
      lancer(file.current.shift()!);
    }
  }

  function ajouter(files: File[]) {
    const videos = files.filter((f) => f.type.startsWith("video/") || /\.(mov|mp4|m4v|webm|avi|mkv)$/i.test(f.name));
    if (videos.length === 0) return;
    const nouveaux: EnvoiVideo[] = videos.map((fichier) => ({
      id: crypto.randomUUID(),
      file: fichier,
      label: fichier.name.replace(/\.\w+$/, ""),
      statut: "attente",
      progression: null,
      erreur: null,
    }));
    setEnvois((l) => [...l, ...nouveaux]);
    file.current.push(...nouveaux);
    demarrerSuivants();
  }

  function annuler(id: string) {
    const controller = controllers.current.get(id);
    if (controller) controller.abort();
    else {
      file.current = file.current.filter((e) => e.id !== id);
      setEnvois((l) => l.filter((e) => e.id !== id));
    }
  }

  function reessayer(item: EnvoiVideo) {
    maj(item.id, { statut: "attente", erreur: null, progression: null });
    file.current.push({ ...item, statut: "attente" });
    demarrerSuivants();
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          ajouter(Array.from(e.dataTransfer.files ?? []));
        }}
        className={cn("rounded-xl border-2 border-dashed p-1.5 transition-colors", dragOver ? "zone-depot zone-depot-active border-coral bg-coral/10" : "zone-depot border-border-strong")}
      >
        <Button type="button" variant="secondary" onClick={() => inputRef.current?.click()} className="w-full">
          ＋ Ajouter des vidéos
        </Button>
        <p className="mt-1 text-center text-[11px] text-text-muted">ou glisse-les ici · elles partent tout de suite</p>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="video/*"
        multiple
        className="hidden"
        onChange={(e) => {
          ajouter(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />
      {envois.map((e) => (
        <div key={e.id} className="flex flex-col gap-1 rounded-lg border border-border bg-ink-raised-2 px-2 py-1.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="min-w-0 truncate font-medium" title={e.file.name}>
              {e.label}
            </span>
            {e.statut !== "ok" && (
              <button
                type="button"
                onClick={() => annuler(e.id)}
                className="shrink-0 rounded-full border border-border-strong px-2 py-0.5 font-medium hover:border-text"
              >
                {e.statut === "erreur" ? "Retirer" : "Annuler"}
              </button>
            )}
          </div>
          {e.statut === "ok" ? (
            <span className="font-medium text-turquoise">✓ Ajoutée</span>
          ) : e.statut === "erreur" ? (
            <>
              <span className="text-danger">{e.erreur}</span>
              <button
                type="button"
                onClick={() => reessayer(e)}
                className="self-start rounded-full border border-text px-2.5 py-0.5 font-semibold text-coral"
              >
                Réessayer
              </button>
            </>
          ) : (
            <>
              <div className="h-2 w-full overflow-hidden rounded-full bg-ink-raised">
                <div
                  className="h-full rounded-full bg-turquoise transition-[width]"
                  style={{ width: `${e.statut === "envoi" ? (e.progression?.pct ?? 0) : 0}%` }}
                />
              </div>
              <span className="tabular-nums text-text-muted">
                {e.statut === "attente"
                  ? `En attente · ${formatTaille(e.file.size)}`
                  : `${e.progression?.pct ?? 0} %${
                      e.progression?.restant != null && e.progression.restant > 1 ? ` · ${formatRestant(e.progression.restant)}` : ""
                    } · ${formatTaille(e.file.size)}${(e.progression?.essai ?? 1) > 1 ? ` · nouvel essai ${e.progression?.essai}` : ""}`}
              </span>
            </>
          )}
        </div>
      ))}
    </div>
  );
}

// Choix de la photo montrée sur la vignette (Casting, lien réal, trombis et
// documents du casting) parmi les photos du profil et celles envoyées pour
// ce rôle.
// Fenêtre « Déplacer vers un autre rôle » : liste les autres rôles du projet, un clic sur « Déplacer » change le profil de
// rôle (ses photos, vidéos, statut, notes et avis le suivent).
function DeplacerProfil({
  entryId,
  projetId,
  roleActuelId,
  nom,
  onClose,
}: {
  entryId: string;
  projetId: string;
  roleActuelId: string;
  nom: string;
  onClose: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [roles, setRoles] = useState<{ id: string; nom: string }[] | null>(null);
  const [cible, setCible] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let annule = false;
    listCastingRolesForProjet(projetId).then((res) => {
      if (annule) return;
      if (res.error) setError(res.error);
      else setRoles((res.roles ?? []).filter((r) => r.id !== roleActuelId));
    });
    return () => {
      annule = true;
    };
  }, [projetId, roleActuelId]);

  function deplacer() {
    if (!cible) return;
    setError(null);
    startTransition(async () => {
      const res = await deplacerCastingEntry(entryId, cible);
      if (res.error) {
        setError(res.error);
        return;
      }
      onClose();
    });
  }

  return (
    <Modale
      titre="↪ Déplacer vers un autre rôle"
      sousTitre={`${nom} change de rôle : ses photos, vidéos, statut, notes et avis du réal le suivent.`}
      onClose={onClose}
      bloquee={pending}
    >
      {roles === null && !error ? (
        <p className="text-sm text-text-muted">Chargement des rôles…</p>
      ) : roles && roles.length === 0 ? (
        <p className="text-sm text-text-muted">Il n&apos;y a pas d&apos;autre rôle sur ce projet.</p>
      ) : (
        roles && (
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Nouveau rôle</span>
            <SelectMenu
              value={cible}
              onChange={(e) => setCible(e.target.value)}
              disabled={pending}
              className="rounded-lg border border-border bg-ink px-3 py-2 text-sm outline-none focus:border-coral"
            >
              <option value="">Choisis un rôle…</option>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.nom}
                </option>
              ))}
            </SelectMenu>
          </label>
        )
      )}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button type="button" variant="ghost" disabled={pending} onClick={onClose}>
          Annuler
        </Button>
        <Button type="button" disabled={pending || !cible} onClick={deplacer}>
          {pending ? "Déplacement…" : "Déplacer"}
        </Button>
      </div>
    </Modale>
  );
}

// Ajout rapide d'une photo de profil depuis la carte (10/12/2026) : bouton, glisser-déposer sur la photo, ou dans la
// fenêtre 🖼️. La photo rejoint la fiche (portrait) et devient celle de la carte.
function useAjoutPhotoCarte(entryId: string, apres?: () => void) {
  const [pending, startTransition] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  function envoyer(file: File) {
    setErreur(null);
    startTransition(async () => {
      const prepare = await prepareImage(file);
      if ("error" in prepare) {
        setErreur(prepare.error);
        return;
      }
      const fd = new FormData();
      fd.set("photo", prepare.file);
      const res = await ajouterPhotoCarteCasting(entryId, fd);
      if (res.error) {
        setErreur(res.error);
        return;
      }
      apres?.();
    });
  }
  const input = (
    <input
      ref={ref}
      type="file"
      accept={ACCEPT_IMAGES}
      className="hidden"
      onChange={(e) => {
        const f = e.target.files?.[0];
        e.target.value = "";
        if (f) envoyer(f);
      }}
    />
  );
  return { input, ouvrir: () => ref.current?.click(), envoyer, pending, erreur };
}

function ChoixVignette({
  entryId,
  photos,
  choisieId,
  onClose,
}: {
  entryId: string;
  photos: PhotoVignette[];
  choisieId: string | null;
  onClose: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const choisie = photos.some((p) => p.id === choisieId) ? choisieId : null;
  const ajout = useAjoutPhotoCarte(entryId, onClose);

  function choisir(photoId: string | null) {
    setError(null);
    startTransition(async () => {
      const res = await choisirVignetteCasting(entryId, photoId);
      if (res.error) {
        setError(res.error);
        return;
      }
      onClose();
    });
  }

  return (
    <Modale
      titre="🖼️ Photo de la vignette"
      sousTitre="Celle qui apparaît dans Casting, sur le lien réal, les trombis et les documents du casting."
      onClose={onClose}
      bloquee={pending || ajout.pending}
    >
      {ajout.input}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="secondary" disabled={pending || ajout.pending} onClick={ajout.ouvrir}>
          {ajout.pending ? "Envoi de la photo…" : "📷 Ajouter une nouvelle photo"}
        </Button>
        <span className="text-xs text-text-muted">Elle va sur sa fiche et devient la photo de la carte.</span>
      </div>
      {ajout.erreur && <p className="text-sm text-danger">{ajout.erreur}</p>}
      {photos.length === 0 ? (
        <p className="text-sm text-text-muted">Aucune photo sur ce profil pour l&apos;instant.</p>
      ) : (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
          {photos.map((p) => (
            <button
              key={p.id}
              type="button"
              disabled={pending}
              onClick={() => choisir(p.id)}
              className="flex flex-col gap-1 text-left disabled:opacity-60"
            >
              <div
                className={cn(
                  "relative aspect-square w-full overflow-hidden rounded-lg border-2 bg-ink-raised-2",
                  choisie === p.id ? "border-coral" : "border-transparent hover:border-coral/50"
                )}
              >
                <Image src={p.url} alt={p.label} fill sizes="150px" className="object-cover" />
                {choisie === p.id && (
                  <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-coral text-xs text-ink">
                    ✓
                  </span>
                )}
              </div>
              <span className="text-center text-[11px] text-text-muted">{p.label}</span>
            </button>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-text-muted">
          {choisie ? "Photo choisie à la main." : "Automatique : essayage du projet, sinon première photo de l'agent, sinon portrait."}
        </span>
        {choisie && (
          <Button type="button" variant="ghost" disabled={pending} onClick={() => choisir(null)}>
            Revenir à l&apos;automatique
          </Button>
        )}
      </div>
      {error && <p className="text-sm text-danger">{error}</p>}
    </Modale>
  );
}

const AGENT_INPUT_CLASS =
  "w-full rounded-lg border border-border bg-ink-raised-2 px-2 py-1 text-xs outline-none focus:border-coral";

// N'a de sens que pour les rôles (categorie_cachet = "role") : les
// figurant·es de figuration n'ont généralement pas d'agent, contrairement
// aux comédien·nes qui tiennent un rôle nommé. L'agent est rattaché à la
// fiche du·de la comédien·ne (pas à cette entrée de casting précise) — le
// modifier ici le met à jour partout où ce profil apparaît.
function AgentSection({
  figurantId,
  agentNom,
  agentEmail,
  agentTelephone,
  agentAgence,
}: {
  figurantId: string;
  agentNom: string | null;
  agentEmail: string | null;
  agentTelephone: string | null;
  agentAgence: string | null;
}) {
  const [editing, setEditing] = useState(false);
  const [pending, startTransition] = useTransition();
  const [nom, setNom] = useState(agentNom ?? "");
  const [email, setEmail] = useState(agentEmail ?? "");
  const [telephone, setTelephone] = useState(agentTelephone ?? "");
  const [agence, setAgence] = useState(agentAgence ?? "");
  const [error, setError] = useState<string | null>(null);

  const hasAgent = !!(agentNom || agentEmail || agentTelephone || agentAgence);

  function save() {
    setError(null);
    const fd = new FormData();
    fd.set("agent_nom", nom);
    fd.set("agent_email", email);
    fd.set("agent_telephone", telephone);
    fd.set("agent_agence", agence);
    startTransition(async () => {
      const result = await updateFigurantAgent(figurantId, fd);
      if (result?.error) setError(result.error);
      else {
        setEditing(false);
      }
    });
  }

  if (editing) {
    return (
      <div className="flex flex-col gap-1.5 rounded-lg border border-coral/40 bg-ink px-2.5 py-2">
        <AgentNomInput
          value={nom}
          onChange={setNom}
          onSelect={(a) => {
            setNom(a.nom);
            setAgence(a.agence ?? "");
            setEmail(a.email ?? "");
            setTelephone(a.telephone ?? "");
          }}
          placeholder="Nom de l'agent"
          className={AGENT_INPUT_CLASS}
        />
        <input aria-label="Agence" value={agence} onChange={(e) => setAgence(e.target.value)} placeholder="Agence" className={AGENT_INPUT_CLASS} />
        <input
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email de l'agent"
          type="email"
          className={AGENT_INPUT_CLASS}
        />
        <input
          value={telephone}
          onChange={(e) => setTelephone(e.target.value)}
          placeholder="Téléphone de l'agent"
          aria-label="Téléphone de l'agent"
          className={AGENT_INPUT_CLASS}
        />
        {error && <span className="text-xs text-danger">{error}</span>}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" taille="petit" type="button" onClick={() => setEditing(false)}>
            Annuler
          </Button>
          <Button type="button" disabled={pending} onClick={save}>
            {pending ? "..." : "Enregistrer"}
          </Button>
        </div>
      </div>
    );
  }

  if (!hasAgent) {
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        className="w-fit rounded-full border border-dashed border-border-strong px-2.5 py-1 text-xs text-text hover:border-coral/60 hover:text-text"
      >
        + Ajouter un agent
      </button>
    );
  }

  return (
    <div className="flex flex-col gap-1 rounded-lg border border-border bg-ink px-2.5 py-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium">
          🎭 Agent : {agentNom || "—"}
          {agentAgence ? ` (${agentAgence})` : ""}
        </span>
        <Button variant="ghost" taille="petit" type="button" onClick={() => setEditing(true)}>
          Modifier
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <ContactIcons telephone={agentTelephone} email={agentEmail} variant="inline" />
        {agentEmail && <AssistantAgentBouton agent={{ email: agentEmail, nom: agentNom, agence: agentAgence, telephone: agentTelephone }} />}
      </div>
    </div>
  );
}

// Liens de la fiche montrés sur la carte : seulement http(s), bande démo d'abord, sans doublon.
export function liensPourCarte(liens: { label: string; url: string }[] | undefined) {
  const vus = new Set<string>();
  return (liens ?? [])
    .filter((l) => /^https?:\/\//i.test(l.url) && !vus.has(l.url) && vus.add(l.url))
    .sort((a, b) => Number(b.label === "Bande démo") - Number(a.label === "Bande démo"));
}

function libelleLien(label: string) {
  if (label === "Bande démo") return "🎬 Bande démo";
  if (label === "Page comédien·ne") return "🌐 Page agence";
  return `🔗 ${label}`;
}

export function CastingEntryManageCard({
  entry,
  portraitUrl,
  photosVignette = [],
  photosPartenaire = [],
  videoUrls,
  photoLabels,
  photos,
  selected,
  onToggleSelect,
  previewItems,
  previewIndex,
  showAgent,
  dateLimiteEnvoi,
  avisReel = [],
  commentairesReel = 0,
  ficheMensu = false,
  origine = null,
  homonymes = null,
  presentiel,
  roleNom = null,
}: {
  entry: CastingEntry;
  portraitUrl: string | null;
  photosVignette?: PhotoVignette[];
  // Couple : photos du ou de la partenaire (sa fiche).
  photosPartenaire?: GalleryPhoto[];
  videoUrls: { url: string; path: string; label: string }[];
  photoLabels: string[];
  photos: CastingEntryPhoto[];
  selected?: boolean;
  onToggleSelect?: () => void;
  previewItems?: PreviewItem[];
  previewIndex?: number;
  showAgent?: boolean;
  dateLimiteEnvoi?: string | null;
  // Ce que les réal ont répondu sur le lien réal.
  avisReel?: AvisReel[];
  commentairesReel?: number;
  // Silhouettes et doublures : bouton « Fiche mensu » (mensurations + contact) sur les profils validés.
  ficheMensu?: boolean;
  // D'où vient le profil (agent, lien du rôle, ajouté par quelqu'un de l'équipe), pages de l'équipe seulement.
  origine?: string | null;
  // Même nom qu'un profil de la base (fiche sans compte, proposée par un agent par exemple).
  homonymes?: Homonymes | null;
  // Jour et créneau de présentiel (page Casting) : choisis depuis la carte.
  presentiel?: { place: PresentielAssignment | null; journees: PresentielJourneeAvecCreneaux[] };
  // Nom du rôle, écrit sur la carte (13/12/2026, demande de Loïc) : dans un rôle très rempli, l'en-tête du rôle est
  // loin au-dessus et on ne savait plus pour quel rôle on regardait un profil.
  roleNom?: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [vignetteOpen, setVignetteOpen] = useState(false);
  const ajoutPhoto = useAjoutPhotoCarte(entry.id);
  const [photoSurvolee, setPhotoSurvolee] = useState(false);
  const [deplacerOpen, setDeplacerOpen] = useState(false);
  // « ↪ Envoyer ailleurs » : vidéos / photos vers une autre carte ; ce qui est coché à l'ouverture.
  const [envoi, setEnvoi] = useState<{ videos?: string[]; photos?: string[] } | null>(null);
  const [pending, startTransition] = useTransition();
  const [statutPending, startStatutTransition] = useTransition();
  const [modePending, startModeTransition] = useTransition();
  const [visiblePending, startVisibleTransition] = useTransition();
  const todayIso = new Date().toISOString().slice(0, 10);

  // Profil envoyé par un agent (08/12/2026, demande de Loïc) : sans coordonnées personnelles, 📞 💬 ✉️ appellent
  // l'agent ; le bloc agent s'affiche dès qu'un agent est connu, quel que soit le rôle ; la bande démo et la page de
  // l'agence sont sur la carte, sans ouvrir la fiche.
  const f = entry.figurants;
  const aUnAgent = !!(f?.agent_nom || f?.agent_email || f?.agent_telephone);
  const contactParAgent = !f?.telephone && !f?.email && !!(f?.agent_telephone || f?.agent_email);
  const liensFiche = liensPourCarte(f?.figurant_liens);

  function removeEntry() {
    // Retirer efface aussi ce que la personne a envoyé pour ce rôle : on demande avant, en disant quoi.
    const nb = [
      photos.length > 0 ? `${photos.length} photo${photos.length > 1 ? "s" : ""}` : null,
      videoUrls.length > 0 ? `${videoUrls.length} vidéo${videoUrls.length > 1 ? "s" : ""}` : null,
    ].filter(Boolean);
    const perdu = nb.length > 0 ? ` (${nb.join(" et ")})` : "";
    const nom = entry.figurants ? nomComplet(entry.figurants) : "ce profil";
    if (
      !window.confirm(
        `Retirer ${nom} de ce rôle ?\n\nSes photos, vidéos et notes pour ce rôle${perdu} seront supprimées définitivement, et ça ne se rattrape pas. Sa fiche dans la base reste.\n\nPour la garder sans l'afficher, change plutôt son statut (Annulé, Indisponible…).`
      )
    )
      return;
    startTransition(async () => {
      const res = await deleteCastingEntry(entry.id);
      if (res?.error) alert(res.error);
    });
  }

  function changeStatut(statut: BookingStatut) {
    startStatutTransition(async () => {
      await updateCastingEntryStatut(entry.id, statut);
    });
  }

  function changeMode(mode: CastingMode) {
    if (mode === entry.mode) return;
    // Selftape et présentiel ne se mélangent pas : passer en selftape retire le profil du planning présentiel
    // (son jour et son heure disparaissent), après confirmation.
    const place = mode === "selftape" ? presentiel?.place : null;
    if (place) {
      const quand = `${jourCourt(place.date)}${place.heureDebut ? ` à ${place.heureDebut.replace(":", "h")}` : ""}`;
      const nom = entry.figurants ? nomComplet(entry.figurants) : "Ce profil";
      if (!window.confirm(`${nom} est convoqué·e en présentiel le ${quand}.\n\nPasser en selftape le·la sort du présentiel (jour et heure supprimés). Continuer ?`)) return;
    }
    startModeTransition(async () => {
      // Le serveur sort le profil du planning présentiel quand il passe en selftape.
      const r = await updateCastingEntryMode(entry.id, mode);
      if (r.error) window.alert(r.error);
    });
  }

  function changeVisible(visible: boolean) {
    if (visible === entry.visible_partage) return;
    startVisibleTransition(async () => {
      await updateCastingEntryVisiblePartage(entry.id, visible);
    });
  }

  const gallery: GalleryPhoto[] = photos.map((p) => ({ src: p.url, alt: p.label }));
  // Toutes ses photos, sans doublon : la vignette d'abord, puis celles envoyées pour ce rôle, puis celles de son profil
  // et ses essayages du projet.
  const toutesLesPhotos: GalleryPhoto[] = Array.from(
    new Map(
      [
        ...(portraitUrl ? [{ src: portraitUrl, alt: nomComplet(entry.figurants) }] : []),
        ...photos.map((p) => ({ src: p.url, alt: p.label })),
        ...photosVignette.map((p) => ({ src: p.url, alt: p.label })),
      ].map(
        (p) => [p.src, p] as const
      )
    ).values()
  );
  // Une photo principale par libellé du rôle ; toutes les autres (doublons de libellé, photos ajoutées) en supplément.
  const { principales: photoByLabel, supplementaires: extraPhotos } = repartirPhotos(photos, photoLabels);

  return (
    <div
      className={cn(
        // Photo à gauche, réglages principaux à droite, le reste sur toute la largeur en dessous : pas de vide sous la photo.
        // Sur téléphone (moins de 480 px) : petite photo à gauche du nom, voir « .carte-casting » dans globals.css.
        "carte-casting carte-survol relative grid w-full grid-cols-1 gap-3 rounded-xl border-2 p-3 transition-colors min-[480px]:grid-cols-[38%_minmax(0,1fr)]",
        selected ? "border-coral bg-coral/10" : "border-border bg-ink-raised"
      )}
    >
      {onToggleSelect && <CaseSelection coche={!!selected} onToggle={onToggleSelect} nom={nomComplet(entry.figurants)} />}
      {/* Grande photo (la vignette du rôle) : un clic ouvre toutes ses photos en grand — celles envoyées pour le rôle
          et celles de son profil, comme sur le lien réal. */}
      <div
        className={cn(
          "carte-casting-photo relative aspect-[4/5] w-full self-start overflow-hidden rounded-lg bg-ink-raised-2",
          photoSurvolee && "outline outline-2 outline-offset-2 outline-coral"
        )}
        // Glisser une image depuis l'ordinateur sur la photo : elle devient la photo du profil.
        onDragOver={(e) => {
          if (!Array.from(e.dataTransfer.types).includes("Files")) return;
          e.preventDefault();
          setPhotoSurvolee(true);
        }}
        onDragLeave={() => setPhotoSurvolee(false)}
        onDrop={(e) => {
          const f = e.dataTransfer.files?.[0];
          setPhotoSurvolee(false);
          if (!f) return;
          e.preventDefault();
          ajoutPhoto.envoyer(f);
        }}
      >
        {ajoutPhoto.input}
        {photoSurvolee && (
          <span className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-ink/80 text-sm font-semibold text-text">
            ⤓ Lâche ici : nouvelle photo
          </span>
        )}
        {ajoutPhoto.pending && (
          <span className="absolute inset-0 z-10 flex items-center justify-center bg-ink/80 text-sm font-semibold text-text">
            Envoi de la photo…
          </span>
        )}
        {portraitUrl ? (
          <BoutonGalerie
            photos={toutesLesPhotos}
            className="absolute inset-0 cursor-zoom-in"
            title="Voir toutes ses photos en grand"
          >
            <Image src={portraitUrl} alt={`Photo de ${nomComplet(entry.figurants)}`} fill sizes="(max-width: 640px) 100vw, 320px" className="object-cover" />
          </BoutonGalerie>
        ) : (
          <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-2 text-center text-sm text-text-muted">
            Pas de photo
            <button
              type="button"
              onClick={ajoutPhoto.ouvrir}
              disabled={ajoutPhoto.pending}
              className="rounded-full border-2 border-border-strong bg-ink px-3 py-1 text-xs font-semibold text-text hover:border-text disabled:opacity-60"
            >
              📷 Ajouter une photo
            </button>
          </span>
        )}
        {ajoutPhoto.erreur && (
          <span role="alert" className="absolute inset-x-1 top-1 z-10 rounded-md border-2 border-danger bg-white px-2 py-1 text-xs font-semibold text-danger">
            {ajoutPhoto.erreur}
          </span>
        )}
        {entry.statut === "valide" && (
          <span className="absolute bottom-2 left-2 rounded-full border-2 border-text bg-white px-2.5 py-1 text-xs font-bold text-text shadow">
            ✓ Validé
          </span>
        )}
        {toutesLesPhotos.length > 0 && (
          <BoutonGalerie
            photos={toutesLesPhotos}
            className="carte-casting-nb-photos absolute bottom-2 right-2 rounded-full border-2 border-text bg-white px-2.5 py-1 text-xs font-semibold text-text shadow hover:bg-ink"
            title="Toutes ses photos : envoyées pour le rôle et celles de son profil"
          >
            📷 {toutesLesPhotos.length} photo{toutesLesPhotos.length > 1 ? "s" : ""}
          </BoutonGalerie>
        )}
      </div>
      <div className="carte-casting-reglages flex min-w-0 flex-col gap-2.5">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex items-start justify-between gap-2 text-left"
        title={open ? "Replier les vidéos et photos du rôle" : "Déplier les vidéos et photos du rôle"}
      >
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="break-words text-base font-semibold leading-tight">{nomComplet(entry.figurants)}</span>
          {roleNom && (
            <span className="break-words text-sm font-semibold text-text" title="Le rôle pour lequel ce profil est proposé">
              🎭 {roleNom}
            </span>
          )}
          {entry.partenaire && (
            <span className="text-sm font-medium text-text-muted" title="A postulé en couple sur ce projet">
              👫 avec {entry.partenaire}
            </span>
          )}
          {origine && <span className="text-sm text-text-muted">{origine}</span>}
        </span>
        <span className="shrink-0 rounded-full border border-border-strong px-2 py-0.5 text-xs font-medium">
          {open ? "▾ Replier" : "▸ Vidéos / photos"}
        </span>
      </button>
      {/* Pastille « selftape envoyée » (13/12/2026, demande de Loïc) : visible d'un coup d'œil en tête de carte, quel que
          soit le statut posé par l'équipe. Texte + pictogramme, jamais la couleur seule. Sous le nom plutôt que sur la
          photo : la photo est trop étroite sur ordinateur, la pastille y était coupée. */}
      {selftapeEnvoyee(entry) && (
        <span
          className="carte-casting-pastille self-start rounded-full border-2 border-text bg-turquoise px-2.5 py-1 text-xs font-bold text-white"
          title={`Selftape envoyée le ${formatDateLong(entry.submitted_at!)}`}
        >
          🎥 Selftape envoyée · {formatDayMonth(entry.submitted_at!)}
        </span>
      )}
      {homonymes && <AlerteHomonyme homonymes={homonymes} />}
      {entry.partenaire && photosPartenaire.length > 0 && (
        <BoutonGalerie
          photos={photosPartenaire}
          className="self-start rounded-full border-2 border-border-strong px-2.5 py-1 text-sm font-medium hover:border-coral/60"
          title={`Voir toutes les photos de ${entry.partenaire}`}
        >
          📷 Photos de {entry.partenaire.split(" ")[0]} ({photosPartenaire.length})
        </BoutonGalerie>
      )}
      {ficheMensu && entry.statut === "valide" && (
        <ButtonLink
          href={`/casting/fiche-mensu/${entry.id}`}
          variant="secondary"
          taille="petit"
          className="self-start"
          title="Mensurations et contact, en PDF ou en texte à copier"
        >
          📏 Fiche mensu
        </ButtonLink>
      )}
      {(avisReel.length > 0 || commentairesReel > 0) && (
        <div className="flex flex-wrap gap-1.5" aria-label="Retour du·de la réal">
          {avisReel.map((a) => (
            <span
              key={`${a.nom}-${a.role}`}
              title={`${a.nom}${a.role ? ` (${a.role})` : ""} : ${AVIS_LIBELLES[a.avis]}`}
              className={cn(
                "rounded-full px-2.5 py-1 text-xs font-semibold text-white",
                a.avis === "oui" ? "bg-turquoise" : a.avis === "non" ? "bg-danger" : "bg-yellow"
              )}
            >
              {a.avis === "oui" ? "✓" : a.avis === "non" ? "✕" : "?"} {a.nom}
            </span>
          ))}
          {commentairesReel > 0 && (
            <span className="rounded-full border border-border-strong px-2.5 py-1 text-xs font-medium" title="Voir dans le fil du lien réal (💬)">
              💬 {commentairesReel}
            </span>
          )}
        </div>
      )}
      {dateLimiteEnvoi && !entry.submitted_at && (() => {
        // Lien rouvert pour cette personne par un rappel de selftape (vue globale, 16/12/2026).
        const limite = dateLimiteEffective(dateLimiteEnvoi, entry.date_limite_perso) ?? dateLimiteEnvoi;
        const rouvert = limite !== dateLimiteEnvoi;
        return (
          <p className={cn("text-sm", limite < todayIso ? "font-medium text-danger" : "text-text-muted")}>
            {limite < todayIso ? "Envoi clos depuis le " : rouvert ? "🔔 Lien rouvert jusqu'au " : "Envoi avant le "}
            {formatDateLong(limite)}
          </p>
        );
      })()}
      <div className="carte-casting-sous-photo flex gap-1.5">
        {(Object.keys(CASTING_MODE_LABELS) as CastingMode[]).map((m) => (
          <button
            key={m}
            type="button"
            disabled={modePending}
            onClick={() => changeMode(m)}
            className={cn(
              "flex-1 rounded-full border-2 px-2 py-1.5 text-sm font-medium transition-colors disabled:opacity-60",
              entry.mode === m
                ? m === "presentiel"
                  ? "border-coral bg-coral/15 text-coral"
                  : "border-turquoise bg-turquoise/15 text-turquoise"
                : "border-border-strong text-text hover:text-text"
            )}
          >
            {m === "presentiel" ? "📅 " : "🎥 "}
            {CASTING_MODE_LABELS[m]}
          </button>
        ))}
      </div>
      {presentiel && entry.mode === "presentiel" && (
        <CreneauPresentiel
          projetId={entry.projet_id}
          roleId={entry.role_id}
          figurantId={entry.figurant_id}
          nom={entry.figurants ? nomComplet(entry.figurants) : "Ce profil"}
          place={presentiel.place}
          journees={presentiel.journees}
        />
      )}
      <div className="flex gap-1.5">
        <button
          type="button"
          disabled={visiblePending}
          onClick={() => changeVisible(true)}
          title="Visible sur le lien de partage réal"
          className={cn(
            "flex-1 rounded-full border-2 px-2 py-1.5 text-sm font-medium transition-colors disabled:opacity-60",
            entry.visible_partage ? "border-turquoise bg-turquoise/15 text-turquoise" : "border-border-strong text-text hover:text-text"
          )}
        >
          👁️ Visible
        </button>
        <button
          type="button"
          disabled={visiblePending}
          onClick={() => changeVisible(false)}
          title="Masqué du lien de partage réal"
          className={cn(
            "flex-1 rounded-full border-2 px-2 py-1.5 text-sm font-medium transition-colors disabled:opacity-60",
            !entry.visible_partage ? "border-danger bg-danger/15 text-danger" : "border-border-strong text-text hover:text-text"
          )}
        >
          🙈 Invisible
        </button>
      </div>
      <MenuStatut
        value={entry.statut as BookingStatut}
        options={CASTING_STATUTS as { value: BookingStatut; label: string; tone: string }[]}
        tone={castingStatutTone(entry.statut)}
        disabled={statutPending}
        onChange={changeStatut}
        label={`Statut de ${entry.figurants ? nomComplet(entry.figurants) : "ce profil"}`}
      />
      <div className="flex flex-wrap items-center gap-1.5">
        {contactParAgent ? (
          <span className="inline-flex items-center gap-1" title="Pas de coordonnées personnelles : on passe par son agent">
            <ContactIcons telephone={f?.agent_telephone} email={f?.agent_email} variant="inline" />
            <span className="text-xs font-medium">🎭 Agent</span>
          </span>
        ) : (
          <ContactIcons telephone={f?.telephone} email={f?.email} variant="inline" />
        )}
        {previewItems && previewIndex !== undefined && <PreviewButton items={previewItems} index={previewIndex} />}
        <button
          type="button"
          onClick={() => setEditOpen(true)}
          title="Modifier la fiche du profil"
          className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-border-strong bg-ink text-sm text-text hover:border-text"
        >
          ✏️
        </button>
        <button
          type="button"
          onClick={() => setVignetteOpen(true)}
          title="Choisir la photo de la vignette"
          className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-border-strong bg-ink text-sm text-text hover:border-text"
        >
          🖼️
        </button>
        <button
          type="button"
          onClick={ajoutPhoto.ouvrir}
          disabled={ajoutPhoto.pending}
          title="Ajouter une photo de profil (elle devient la photo de la carte)"
          aria-label="Ajouter une photo de profil"
          className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-border-strong bg-ink text-sm text-text hover:border-text disabled:opacity-60"
        >
          📷
        </button>
        {editOpen && <FigurantEditModal figurantId={entry.figurant_id} onClose={() => setEditOpen(false)} />}
        {vignetteOpen && (
          <ChoixVignette
            entryId={entry.id}
            photos={photosVignette}
            choisieId={entry.photo_vignette_id}
            onClose={() => setVignetteOpen(false)}
          />
        )}
      </div>
      </div>
      {/* Sur toute la largeur de la carte, sous la photo (demande de Loïc, 07/12/2026). */}
      <div className="carte-casting-suite flex min-w-0 flex-col gap-2.5 min-[480px]:col-span-2">
      {liensFiche.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {liensFiche.map((l) => (
            <a
              key={l.url}
              href={l.url}
              target="_blank"
              rel="noopener noreferrer"
              title={l.url}
              className="inline-flex items-center gap-1 rounded-full border border-border-strong bg-ink px-3 py-1 text-xs font-semibold text-text hover:border-text"
            >
              {libelleLien(l.label)} ↗
            </a>
          ))}
        </div>
      )}
      {(showAgent || aUnAgent) && (
        <AgentSection
          figurantId={entry.figurant_id}
          agentNom={entry.figurants?.agent_nom ?? null}
          agentEmail={entry.figurants?.agent_email ?? null}
          agentTelephone={entry.figurants?.agent_telephone ?? null}
          agentAgence={entry.figurants?.agent_agence ?? null}
        />
      )}

      {open && (
        <div className="flex flex-col gap-3 border-t border-border pt-3">
          {videoUrls.map((v, i) => (
            <VideoWithRemove
              key={v.path}
              entryId={entry.id}
              url={v.url}
              path={v.path}
              label={v.label}
              position={i + 1}
              onEnvoyer={() => setEnvoi({ videos: [v.path] })}
            />
          ))}
          <AddVideoButton entryId={entry.id} />

          {(photoLabels.length > 0 || extraPhotos.length > 0) && (
            <div className="grid grid-cols-3 gap-2">
              {photoLabels.map((label) => {
                const photo = photoByLabel.get(label);
                return photo ? (
                  <ExistingPhoto
                    key={label}
                    photo={photo}
                    gallery={gallery}
                    index={gallery.findIndex((g) => g.src === photo.url)}
                    onEnvoyer={() => setEnvoi({ photos: [photo.id] })}
                  />
                ) : (
                  <PhotoUploadSlot key={label} entryId={entry.id} label={label} />
                );
              })}
              {extraPhotos.map((photo) => (
                <ExistingPhoto
                  key={photo.id}
                  photo={photo}
                  gallery={gallery}
                  index={gallery.findIndex((g) => g.src === photo.url)}
                  onEnvoyer={() => setEnvoi({ photos: [photo.id] })}
                />
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-start gap-2">
            <AjoutPhotoLibre entryId={entry.id} />
            <ReprisePhoto entryId={entry.id} label="Photo" titreBouton="📂 Ajouter une photo de son profil ou de sa candidature" />
          </div>
          {(videoUrls.length > 0 || photos.length > 0) && (
            <Button
              type="button"
              variant="secondary"
              className="self-start"
              onClick={() => setEnvoi({})}
              title="Ses vidéos ou photos sont sur la mauvaise carte : les envoyer vers un autre de ses rôles ou un autre profil"
            >
              ↪ Envoyer des vidéos / photos vers une autre carte
            </Button>
          )}
        </div>
      )}
      {envoi && (
        <EnvoyerMedias
          entryId={entry.id}
          nom={entry.figurants ? nomComplet(entry.figurants) : "ce profil"}
          videos={videoUrls.map((v) => ({ path: v.path, label: v.label }))}
          photos={photos}
          depart={envoi}
          onClose={() => setEnvoi(null)}
        />
      )}

      {entry.booking_id && (
        <ButtonLink variant="ghost" taille="petit"
          href={`/bookings/${entry.booking_id}`}
        >
          → Voir le booking
        </ButtonLink>
      )}

      {(entry.reponses ?? []).length > 0 && (
        <div className="flex flex-col gap-0.5 rounded-lg border border-border bg-ink px-2 py-1.5 text-xs">
          {entry.reponses.map((r) => (
            <p key={r.question}>
              {r.question}{" "}
              <strong className={r.reponse === "oui" ? "text-turquoise" : "text-danger"}>
                {r.reponse === "oui" ? "Oui" : "Non"}
              </strong>
              {r.precision ? <span className="text-text-muted"> — {r.precision}</span> : null}
            </p>
          ))}
        </div>
      )}

      <EntryNotesField initialValue={entry.notes} onSave={(notes) => updateCastingEntryNotes(entry.id, notes)} />

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="ghost" disabled={pending} onClick={() => setDeplacerOpen(true)}>
          ↪ Déplacer vers un autre rôle
        </Button>
        <Button type="button" variant="ghost" disabled={pending} onClick={removeEntry}>
          Retirer du rôle
        </Button>
      </div>
      {deplacerOpen && (
        <DeplacerProfil
          entryId={entry.id}
          projetId={entry.projet_id}
          roleActuelId={entry.role_id}
          nom={entry.figurants ? nomComplet(entry.figurants) : "Ce profil"}
          onClose={() => setDeplacerOpen(false)}
        />
      )}
      </div>
    </div>
  );
}
