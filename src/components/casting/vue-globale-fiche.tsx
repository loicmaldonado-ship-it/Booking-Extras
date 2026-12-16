"use client";

// Fiche rapide d'un profil dans la vue globale du Casting (16/12/2026, demande de Loïc : « quand on clique sur un
// profil, une fenêtre qui résume son état, on voit ses vidéos et ce qu'on va mettre dans le lien réal, et on peut lui
// écrire pour le relancer : un truc rapide pour agir sur tout le profil »).
import { createContext, useContext, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Image from "@/components/ui/image";
import { Modale } from "@/components/ui/modale";
import { Button, ButtonLink } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";
import { MenuStatut } from "@/components/ui/menu-statut";
import { cn } from "@/lib/cn";
import { CASTING_STATUTS, castingStatutTone } from "@/lib/casting/types";
import type { BookingStatut } from "@/lib/bookings/types";
import { formatDayMonth } from "@/lib/format-date";
import { dateLimitePassee } from "@/lib/casting/date-limite";
import {
  basculerMediaReel,
  updateCastingEntryNotes,
  updateCastingEntryStatut,
  updateCastingEntryVisiblePartage,
  updateCastingVideoLabel,
  setCastingVideoPosition,
  ordonnerPhotosCasting,
  choisirVignetteCasting,
} from "@/lib/casting/actions";
import { ZoomableImage } from "@/components/ui/zoomable-image";
import { chargerFicheRapide, type FicheRapide, type MediaFiche } from "@/lib/casting/fiche-rapide";
import { RappelSelftape } from "@/components/casting/vue-globale-client";
import { useFiltreNom, useFiltrePersonne, type PersonneIndex } from "@/components/casting/vue-globale-recherche";
import { AddVideoButton, AjoutPhotoLibre } from "@/components/casting/casting-entry-manage-card";
import { EnvoyerMedias } from "@/components/casting/envoyer-medias";
import { CaseSelection, CocherTout } from "@/components/casting/vue-globale-selection";

type Personne = PersonneIndex & { entryId: string };
// Les personnes d'un rôle, dans l'ordre de la liste : la fiche passe de l'une à l'autre avec les flèches.
const ListeContexte = createContext<{ roleId: string; personnes: Personne[] }>({ roleId: "", personnes: [] });
export function ListeRole({ roleId, personnes, children }: { roleId: string; personnes: Personne[]; children: ReactNode }) {
  const garde = useFiltreNom();
  return (
    <ListeContexte.Provider value={{ roleId, personnes }}>
      {/* Cases à cocher (16/12/2026) : tout le rôle d'un coup, pour la barre d'actions de la page Casting. */}
      <div className="mt-2">
        <CocherTout roleId={roleId} entryIds={personnes.filter((p) => garde(p.nom)).map((p) => p.entryId)} libelle="tout le rôle" />
      </div>
      {children}
    </ListeContexte.Provider>
  );
}

// Une partie de la liste d'un rôle (« 👁️ Dans le lien réal »…) : son titre avec le nombre de personnes affichées, et
// rien du tout quand la recherche n'y laisse personne.
export function PartieListe({ titre, personnes, children }: { titre: string; personnes: { entryId: string; nom: string }[]; children: ReactNode }) {
  const garde = useFiltreNom();
  const { roleId } = useContext(ListeContexte);
  const affichees = personnes.filter((p) => garde(p.nom));
  if (affichees.length === 0) return null;
  return (
    <div className="mt-3 flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-strong pb-1">
        <h4 className="text-sm font-semibold text-text">
          {titre} · {affichees.length}
        </h4>
        <CocherTout roleId={roleId} entryIds={affichees.map((p) => p.entryId)} libelle="la partie" />
      </div>
      {children}
    </div>
  );
}

// Une ligne de la vue globale : un clic ouvre la fiche rapide du profil.
export function LigneProfil({ children, ...moi }: Personne & { children: ReactNode }) {
  const { nom } = moi;
  // La personne affichée dans la fiche ouverte depuis cette ligne (elle change avec les flèches).
  const [courant, setCourant] = useState<Personne | null>(null);
  const garde = useFiltrePersonne();
  const { roleId, personnes } = useContext(ListeContexte);
  const liste = personnes.filter(garde);
  // Cachée quand la recherche ne trouve ni son nom ni son rôle, ou hors du tri choisi (la fiche ouverte reste ouverte).
  if (!garde(moi) && !courant) return null;
  const i = courant ? liste.findIndex((p) => p.entryId === courant.entryId) : -1;
  return (
    <li className="flex items-center gap-1.5">
      {/* La case avant la photo : sélection rapide (barre d'actions en bas, comme sur la page Casting). */}
      <CaseSelection roleId={roleId} entryId={moi.entryId} nom={nom} />
      <button
        type="button"
        onClick={() => setCourant(moi)}
        aria-label={`Ouvrir la fiche de ${nom}`}
        className="grid min-w-0 flex-1 grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-3 rounded-xl px-2 py-1.5 text-left hover:bg-ink-raised-2"
      >
        {children}
      </button>
      {courant && (
        <FicheProfil
          entryId={courant.entryId}
          nom={courant.nom}
          onClose={() => setCourant(null)}
          position={i >= 0 ? { rang: i + 1, total: liste.length } : null}
          precedent={i > 0 ? liste[i - 1] : null}
          suivant={i >= 0 && i < liste.length - 1 ? liste[i + 1] : null}
          aller={setCourant}
        />
      )}
    </li>
  );
}

function FicheProfil({
  entryId,
  nom,
  onClose,
  position,
  precedent,
  suivant,
  aller,
}: {
  entryId: string;
  nom: string;
  onClose: () => void;
  position: { rang: number; total: number } | null;
  precedent: Personne | null;
  suivant: Personne | null;
  aller: (p: Personne) => void;
}) {
  const router = useRouter();
  const [fiche, setFiche] = useState<FicheRapide | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  // Change à chaque rechargement demandé (après un rappel envoyé) : la fiche est relue.
  const [version, setVersion] = useState(0);
  const [enCours, startTransition] = useTransition();
  const [notes, setNotes] = useState("");
  const [notesEnregistrees, setNotesEnregistrees] = useState(false);
  const [modifie, setModifie] = useState(false);
  // Passage à une autre personne avec les flèches : la fiche repart de zéro (chargement, note, message d'erreur).
  const [affiche, setAffiche] = useState(entryId);
  const [envoiOuvert, setEnvoiOuvert] = useState(false);
  if (affiche !== entryId) {
    setAffiche(entryId);
    setEnvoiOuvert(false);
    setFiche(null);
    setErreur(null);
    setNotes("");
    setNotesEnregistrees(false);
  }
  const repere = useRef<HTMLSpanElement>(null);
  // Flèches ← → du clavier : personne précédente / suivante du rôle. Pas quand on écrit (note, message), quand un menu
  // ou une vidéo a la main, ni quand une autre fenêtre est ouverte par-dessus (le rappel).
  useEffect(() => {
    function surTouche(e: KeyboardEvent) {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      if (e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const cible = e.target as HTMLElement | null;
      if (cible?.closest('input, textarea, select, video, audio, [contenteditable="true"], [role="menu"], [role="listbox"], [role="slider"]')) return;
      const fenetres = document.querySelectorAll('[role="dialog"]');
      if (!repere.current || !fenetres[fenetres.length - 1]?.contains(repere.current)) return;
      const vers = e.key === "ArrowLeft" ? precedent : suivant;
      if (!vers) return;
      e.preventDefault();
      aller(vers);
    }
    document.addEventListener("keydown", surTouche);
    return () => document.removeEventListener("keydown", surTouche);
  }, [precedent, suivant, aller]);

  useEffect(() => {
    let actif = true;
    chargerFicheRapide(entryId)
      .then((r) => {
        if (!actif) return;
        if (r.error || !r.fiche) return setErreur(r.error ?? "Profil introuvable.");
        setFiche(r.fiche);
        setNotes(r.fiche.notes);
      })
      .catch(() => actif && setErreur("Impossible de charger la fiche : vérifie la connexion."));
    return () => {
      actif = false;
    };
  }, [entryId, version]);
  const recharger = () => setVersion((v) => v + 1);
  // Une vidéo ou des photos ajoutées depuis la fiche : elle se relit, et la vue globale suivra à la fermeture.
  const apresAjout = () => {
    setModifie(true);
    recharger();
  };

  function fermer() {
    onClose();
    // Ce qui a changé dans la fiche se voit dans la vue globale en la refermant.
    if (modifie) router.refresh();
  }

  function agir(action: () => Promise<{ error?: string }>, local: (f: FicheRapide) => FicheRapide) {
    if (!fiche) return;
    const avant = fiche;
    setErreur(null);
    setFiche(local(fiche));
    setModifie(true);
    startTransition(async () => {
      const r = await action();
      if (r.error) {
        setErreur(r.error);
        setFiche(avant);
      }
    });
  }

  const changerStatut = (statut: BookingStatut) =>
    agir(() => updateCastingEntryStatut(entryId, statut), (f) => ({ ...f, statut }));
  const montrerAuReel = (visible: boolean) =>
    agir(() => updateCastingEntryVisiblePartage(entryId, visible), (f) => ({ ...f, visibleReel: visible }));
  const basculerMedia = (m: MediaFiche) =>
    agir(
      () => basculerMediaReel(entryId, m.cle, m.surLienReel),
      (f) => ({ ...f, medias: f.medias.map((x) => (x.cle === m.cle ? { ...x, surLienReel: !x.surLienReel } : x)) })
    );
  // Nouveau nom d'une vidéo (le même que sur la carte du Casting et sur le lien réal).
  const renommerVideo = (m: MediaFiche, label: string) =>
    agir(
      () => updateCastingVideoLabel(entryId, m.path!, label),
      (f) => ({ ...f, medias: f.medias.map((x) => (x.cle === m.cle ? { ...x, label: label.trim() || x.label } : x)) })
    );
  // Ordre des vidéos (le même sur la carte du Casting et sur le lien réal) : une place avant ou après.
  const deplacerVideo = (m: MediaFiche, sens: -1 | 1) => {
    const liste = fiche?.medias.filter((x) => x.type === "video") ?? [];
    const de = liste.findIndex((x) => x.cle === m.cle);
    const vers = de + sens;
    if (de === -1 || vers < 0 || vers >= liste.length) return;
    agir(
      () => setCastingVideoPosition(entryId, m.path!, vers + 1),
      (f) => {
        const videos = f.medias.filter((x) => x.type === "video");
        const [bouge] = videos.splice(de, 1);
        videos.splice(vers, 0, bouge);
        return { ...f, medias: [...videos, ...f.medias.filter((x) => x.type !== "video")] };
      }
    );
  };
  // Ordre des photos (le même sur la carte, dans l'aperçu et sur le lien réal) : une place avant ou après.
  const deplacerPhoto = (m: MediaFiche, sens: -1 | 1) => {
    const liste = fiche?.medias.filter((x) => x.type === "photo") ?? [];
    const de = liste.findIndex((x) => x.cle === m.cle);
    const vers = de + sens;
    if (de === -1 || vers < 0 || vers >= liste.length) return;
    const nouvelle = [...liste];
    const [bouge] = nouvelle.splice(de, 1);
    nouvelle.splice(vers, 0, bouge);
    agir(
      () => ordonnerPhotosCasting(entryId, nouvelle.flatMap((x) => (x.photoId ? [x.photoId] : []))),
      (f) => ({ ...f, medias: [...f.medias.filter((x) => x.type === "video"), ...nouvelle] })
    );
  };
  // Photo choisie comme vignette du profil sur le lien réal (même choix que « Photo principale » sur la carte).
  function choisirVignette(m: MediaFiche) {
    if (!m.photoId) return;
    setErreur(null);
    setModifie(true);
    startTransition(async () => {
      const r = await choisirVignetteCasting(entryId, m.photoId!);
      if (r.error) setErreur(r.error);
      else recharger();
    });
  }
  function enregistrerNotes() {
    setErreur(null);
    setNotesEnregistrees(false);
    setModifie(true);
    startTransition(async () => {
      const r = await updateCastingEntryNotes(entryId, notes);
      if (r.error) setErreur(r.error);
      else setNotesEnregistrees(true);
    });
  }

  const videos = fiche?.medias.filter((m) => m.type === "video") ?? [];
  const photos = fiche?.medias.filter((m) => m.type === "photo") ?? [];
  // « ↪ Envoyer ailleurs » (16/12/2026) : vidéos et photos du rôle vers une autre carte, comme sur la carte du Casting.
  const videosEnvoyables = videos.flatMap((v) => (v.path ? [{ path: v.path, label: v.label }] : []));
  const photosEnvoyables = photos.flatMap((p) => (p.duRole && p.photoId ? [{ id: p.photoId, label: p.label, url: p.url }] : []));

  return (
    <Modale titre={fiche?.nom ?? nom} sousTitre={fiche ? `Rôle : ${fiche.role.nom}` : "Chargement…"} onClose={fermer} large>
      <span ref={repere} hidden />
      {position && position.total > 1 && (
        <nav aria-label="Passer d'un profil à l'autre dans le rôle" className="mb-4 flex flex-wrap items-center justify-between gap-2 text-sm">
          <button
            type="button"
            disabled={!precedent}
            onClick={() => precedent && aller(precedent)}
            className="max-w-[40%] truncate rounded-full border border-border-strong px-3 py-1 font-semibold hover:border-text disabled:opacity-40 disabled:hover:border-border-strong"
          >
            ← {precedent ? precedent.nom : "Précédent"}
          </button>
          <span className="text-center">
            <strong>
              {position.rang} / {position.total}
            </strong>{" "}
            dans le rôle · flèches ← → du clavier
          </span>
          <button
            type="button"
            disabled={!suivant}
            onClick={() => suivant && aller(suivant)}
            className="max-w-[40%] truncate rounded-full border border-border-strong px-3 py-1 font-semibold hover:border-text disabled:opacity-40 disabled:hover:border-border-strong"
          >
            {suivant ? suivant.nom : "Suivant"} →
          </button>
        </nav>
      )}
      {!fiche ? (
        <p className="text-sm text-text-muted">{erreur ?? "Chargement de la fiche…"}</p>
      ) : (
        <div className="flex flex-col gap-5">
          <section className="flex flex-wrap gap-4">
            <div className="relative h-36 w-28 shrink-0 overflow-hidden rounded-xl border border-border-strong bg-ink-raised-2">
              {fiche.portrait && <Image src={fiche.portrait} alt="" fill sizes="112px" className="object-cover" />}
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-2 text-sm">
              <MenuStatut
                value={fiche.statut}
                options={CASTING_STATUTS as { value: BookingStatut; label: string; tone: string }[]}
                tone={castingStatutTone(fiche.statut)}
                disabled={enCours}
                onChange={changerStatut}
                label={`Statut de ${fiche.nom}`}
              />
              <span>
                {fiche.recueLe
                  ? `🎥 Selftape reçue le ${formatDayMonth(fiche.recueLe)}`
                  : fiche.mode === "presentiel"
                    ? "📅 En présentiel (pas de selftape demandée)"
                    : "⏳ Selftape pas encore reçue"}
              </span>
              {fiche.mode === "selftape" && !fiche.recueLe && (
                <>
                  <span>
                    {fiche.rappelLe
                      ? `🔔 Relancé·e le ${formatDayMonth(fiche.rappelLe)}${fiche.rappels > 1 ? ` (${fiche.rappels} fois)` : ""}`
                      : "🔔 Jamais relancé·e"}
                  </span>
                  {fiche.ouvertJusquau && (
                    <span>
                      {dateLimitePassee(fiche.ouvertJusquau)
                        ? `🔒 Son lien d'envoi est fermé depuis le ${formatDayMonth(fiche.ouvertJusquau)}`
                        : `🔓 Son lien d'envoi est ouvert jusqu'au ${formatDayMonth(fiche.ouvertJusquau)}`}
                    </span>
                  )}
                </>
              )}
              <div className="mt-1 flex flex-wrap gap-2">
                {fiche.peutRelancer && (
                  <RappelSelftape
                    role={fiche.role}
                    libelle="🔔 Le relancer pour sa selftape"
                    superposee
                    onEnvoye={() => {
                      setModifie(true);
                      recharger();
                    }}
                    personnes={[
                      {
                        entryId: fiche.entryId,
                        nom: fiche.nom,
                        joignable: fiche.joignable,
                        viaAgent: fiche.viaAgent,
                        rappelLe: fiche.rappelLe,
                        rappels: fiche.rappels,
                        ouvertJusquau: fiche.ouvertJusquau,
                      },
                    ]}
                  />
                )}
                <ButtonLink href={`/casting?profil=${fiche.figurantId}`} variant="secondary" taille="petit">
                  Sa carte complète dans le Casting →
                </ButtonLink>
              </div>
              {!fiche.joignable && fiche.mode === "selftape" && !fiche.recueLe && (
                <span className="text-xs text-text-muted">Pas d&apos;email ni d&apos;agent : pas de relance possible depuis le site.</span>
              )}
            </div>
          </section>

          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold">Sur le lien réal</h3>
            <div className="flex flex-wrap items-center gap-2">
              <ChoixBouton actif={fiche.visibleReel} disabled={enCours} onClick={() => montrerAuReel(true)}>
                👁️ Montré au réal
              </ChoixBouton>
              <ChoixBouton actif={!fiche.visibleReel} disabled={enCours} onClick={() => montrerAuReel(false)}>
                🚫 Pas montré
              </ChoixBouton>
            </div>
            <p className="text-xs text-text-muted">
              {!fiche.role.visibleReel
                ? "Le rôle entier est masqué du lien réal pour l'instant : personne de ce rôle n'y apparaît."
                : fiche.visibleReel
                  ? "Le·la réal voit ce profil, avec les vidéos et photos marquées « Sur le lien » ci-dessous."
                  : "Le·la réal ne voit pas ce profil. Ce qui est marqué « Sur le lien » ci-dessous apparaîtra quand tu le montreras."}
            </p>
          </section>

          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold">Vidéos · {videos.length}</h3>
            <div className="sm:max-w-sm">
              <AddVideoButton key={entryId} entryId={entryId} onAjout={apresAjout} />
            </div>
            {videosEnvoyables.length + photosEnvoyables.length > 0 && (
              <button
                type="button"
                onClick={() => setEnvoiOuvert(true)}
                title="Vidéos ou photos sur la mauvaise carte : les envoyer vers un autre de ses rôles ou un autre profil"
                className="self-start rounded-full border-2 border-border-strong px-3 py-1 text-sm font-semibold hover:border-text"
              >
                ↪ Envoyer des vidéos / photos vers une autre carte
              </button>
            )}
            {envoiOuvert && fiche && (
              <EnvoyerMedias
                entryId={entryId}
                nom={fiche.nom}
                videos={videosEnvoyables}
                photos={photosEnvoyables}
                onClose={() => setEnvoiOuvert(false)}
                onFait={apresAjout}
              />
            )}
            {videos.length === 0 ? (
              <p className="text-sm text-text-muted">Aucune vidéo pour ce rôle.</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {videos.map((v, i) => (
                  <figure key={v.cle} className={cn("flex flex-col gap-1.5", !v.surLienReel && "opacity-60")}>
                    {videos.length > 1 && v.path && (
                      <span className="flex flex-wrap items-center gap-2 text-xs">
                        <strong>
                          Place {i + 1} / {videos.length}
                        </strong>
                        <button
                          type="button"
                          disabled={enCours || i === 0}
                          onClick={() => deplacerVideo(v, -1)}
                          aria-label={`Mettre « ${v.label} » avant`}
                          className="rounded-full border border-border-strong px-2.5 py-0.5 font-semibold hover:border-text disabled:opacity-40 disabled:hover:border-border-strong"
                        >
                          ← Avant
                        </button>
                        <button
                          type="button"
                          disabled={enCours || i === videos.length - 1}
                          onClick={() => deplacerVideo(v, 1)}
                          aria-label={`Mettre « ${v.label} » après`}
                          className="rounded-full border border-border-strong px-2.5 py-0.5 font-semibold hover:border-text disabled:opacity-40 disabled:hover:border-border-strong"
                        >
                          Après →
                        </button>
                      </span>
                    )}
                    <video src={v.url} controls preload="metadata" playsInline className="aspect-video w-full rounded-xl bg-black" />
                    <figcaption className="flex flex-col gap-1.5 text-xs">
                      <NomVideo key={v.label} media={v} disabled={enCours} onRenommer={(label) => renommerVideo(v, label)} />
                      <BoutonLien media={v} disabled={enCours} onClick={() => basculerMedia(v)} />
                    </figcaption>
                  </figure>
                ))}
              </div>
            )}
          </section>

          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold">Photos · {photos.length}</h3>
            <div className="self-start">
              <AjoutPhotoLibre key={entryId} entryId={entryId} onAjout={apresAjout} />
            </div>
            {photos.length === 0 ? (
              <p className="text-sm text-text-muted">Aucune photo.</p>
            ) : (
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
                {photos.map((p, i) => (
                  <figure key={p.cle} className={cn("flex flex-col gap-1", !p.surLienReel && "opacity-60")}>
                    {/* Clic ou 🔍 : la photo en grand sur la page (← → pour les autres, Échap pour revenir), plus d'onglet. */}
                    <div className="relative aspect-[3/4] overflow-hidden rounded-xl bg-ink-raised-2">
                      <ZoomableImage
                        src={p.url}
                        alt={p.label}
                        sizes="160px"
                        gallery={photos.map((x) => ({ src: x.url, alt: x.label }))}
                        index={i}
                      />
                      {p.photoId && p.photoId === fiche.vignetteReelId && (
                        <span className="pointer-events-none absolute left-1.5 top-1.5 rounded-full border border-text bg-ink px-2 py-0.5 text-[11px] font-semibold text-text">
                          ⭐ Vignette du lien réal
                        </span>
                      )}
                      <span
                        aria-hidden
                        className="pointer-events-none absolute bottom-1.5 right-1.5 flex h-7 w-7 items-center justify-center rounded-full border border-border-strong bg-ink text-sm"
                      >
                        🔍
                      </span>
                    </div>
                    <figcaption className="flex flex-col gap-1 text-xs">
                      <span className="truncate">{p.label}</span>
                      {p.photoId && p.photoId !== fiche.vignetteReelId && (
                        <button
                          type="button"
                          disabled={enCours}
                          onClick={() => choisirVignette(p)}
                          title="Cette photo devient la vignette du profil sur le lien réal"
                          className="self-start rounded-full border border-border-strong px-2 py-0.5 font-semibold hover:border-text"
                        >
                          ⭐ En vignette
                        </button>
                      )}
                      {photos.length > 1 && p.photoId && (
                        <span className="flex flex-wrap items-center gap-1">
                          <button
                            type="button"
                            disabled={enCours || i === 0}
                            onClick={() => deplacerPhoto(p, -1)}
                            aria-label={`Mettre la photo ${i + 1} avant`}
                            className="rounded-full border border-border-strong px-2 py-0.5 font-semibold hover:border-text disabled:opacity-40 disabled:hover:border-border-strong"
                          >
                            ← Avant
                          </button>
                          <button
                            type="button"
                            disabled={enCours || i === photos.length - 1}
                            onClick={() => deplacerPhoto(p, 1)}
                            aria-label={`Mettre la photo ${i + 1} après`}
                            className="rounded-full border border-border-strong px-2 py-0.5 font-semibold hover:border-text disabled:opacity-40 disabled:hover:border-border-strong"
                          >
                            Après →
                          </button>
                        </span>
                      )}
                      <BoutonLien media={p} disabled={enCours} onClick={() => basculerMedia(p)} />
                    </figcaption>
                  </figure>
                ))}
              </div>
            )}
          </section>

          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold">Notes de l&apos;équipe</h3>
            <Textarea
              rows={3}
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                setNotesEnregistrees(false);
              }}
              placeholder="Ce que l'équipe veut retenir sur ce profil pour ce rôle"
            />
            <div className="flex items-center gap-3">
              <Button type="button" taille="petit" onClick={enregistrerNotes} disabled={enCours || notes === fiche.notes}>
                Enregistrer la note
              </Button>
              {notesEnregistrees && <span className="text-xs">✓ Note enregistrée</span>}
            </div>
          </section>

          {erreur && <p role="alert" className="text-sm font-medium text-danger">{erreur}</p>}
          <div className="flex justify-end">
            <Button type="button" onClick={fermer}>
              Fermer
            </Button>
          </div>
        </div>
      )}
    </Modale>
  );
}

function ChoixBouton({ actif, disabled, onClick, children }: { actif: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={actif}
      disabled={disabled || actif}
      onClick={onClick}
      className={cn(
        "rounded-full border-2 px-3 py-1 text-sm font-semibold disabled:cursor-default",
        actif ? "border-text bg-text text-ink" : "border-border-strong text-text hover:border-text"
      )}
    >
      {children}
    </button>
  );
}

// Nom d'une vidéo, avec « ✏️ Renommer » : un champ, Enregistrer (ou Entrée) et Annuler (ou Échap).
function NomVideo({ media, disabled, onRenommer }: { media: MediaFiche; disabled?: boolean; onRenommer: (label: string) => void }) {
  const [edition, setEdition] = useState(false);
  const [valeur, setValeur] = useState(media.label);
  if (!media.path) return <span className="font-medium">{media.label}</span>;
  function valider() {
    const nom = valeur.trim();
    setEdition(false);
    if (nom && nom !== media.label) onRenommer(nom);
    else setValeur(media.label);
  }
  if (!edition)
    return (
      <span className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 break-words font-medium">{media.label}</span>
        <button
          type="button"
          disabled={disabled}
          onClick={() => setEdition(true)}
          className="rounded-full border border-border-strong px-2.5 py-0.5 font-semibold hover:border-text"
        >
          ✏️ Renommer
        </button>
      </span>
    );
  return (
    <span className="flex flex-wrap items-center gap-2">
      <input
        autoFocus
        value={valeur}
        maxLength={200}
        onChange={(e) => setValeur(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") valider();
          if (e.key === "Escape") {
            // Échap annule le nom sans refermer la fiche.
            e.stopPropagation();
            e.nativeEvent.stopImmediatePropagation();
            setValeur(media.label);
            setEdition(false);
          }
        }}
        aria-label="Nouveau nom de la vidéo"
        className="min-w-0 flex-1 rounded-lg border border-border-strong bg-ink px-2 py-1 text-sm max-sm:text-base"
      />
      <button type="button" onClick={valider} className="rounded-full border border-text bg-text px-2.5 py-0.5 font-semibold text-ink">
        Enregistrer
      </button>
      <button
        type="button"
        onClick={() => {
          setValeur(media.label);
          setEdition(false);
        }}
        className="rounded-full border border-border-strong px-2.5 py-0.5 font-semibold hover:border-text"
      >
        Annuler
      </button>
    </span>
  );
}

function BoutonLien({ media, disabled, onClick }: { media: MediaFiche; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      title={media.surLienReel ? "Retirer du lien réal (rien n'est supprimé)" : "Remettre sur le lien réal"}
      className="self-start rounded-full border border-border-strong px-2.5 py-0.5 font-semibold hover:border-text"
    >
      {media.surLienReel ? "✓ Sur le lien · retirer" : "✗ Retiré du lien · remettre"}
    </button>
  );
}
