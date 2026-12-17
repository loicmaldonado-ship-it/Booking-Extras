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
  deleteCastingPhoto,
  removeCastingVideo,
} from "@/lib/casting/actions";
import { useConfirmation } from "@/components/ui/confirmation";
import { ZoomableImage } from "@/components/ui/zoomable-image";
import { chargerFicheRapide, type FicheRapide, type MediaFiche } from "@/lib/casting/fiche-rapide";
import { RappelSelftape } from "@/components/casting/vue-globale-client";
import { useFiltreNom, useFiltrePersonne, type PersonneIndex } from "@/components/casting/vue-globale-recherche";
import { AddVideoButton, AjoutPhotoLibre, PhotoUploadSlot, ReprisePhoto } from "@/components/casting/casting-entry-manage-card";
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

// La personne d'avant ou d'après pour les flèches de la fiche : une ligne de la vue globale, ou une carte de la page
// Casting (fenêtre « 🎬 Vidéos / photos »).
type Voisin = { entryId: string; nom: string };

const PETIT_BOUTON =
  "rounded-full border border-border-strong px-2.5 py-0.5 font-semibold hover:border-text disabled:opacity-40 disabled:hover:border-border-strong";

// Fiche d'un profil pour un rôle, en deux formes :
// - « fiche » (vue globale) : son état (statut, selftape, relance), ce qui va sur le lien réal, ses médias, les notes ;
// - « medias » (page Casting, 17/12/2026, demande de Loïc : « plutôt que ça se déplie, une fenêtre pop-up, et dire ça
//   c'est visible, ça c'est pas visible ») : ce qui va sur le lien réal et ses vidéos / photos, à la place de la carte
//   qui se dépliait. Le statut, les notes et la relance restent sur la carte.
export function FicheProfil<P extends Voisin>({
  entryId,
  nom,
  onClose,
  position,
  precedent,
  suivant,
  aller,
  variante = "fiche",
}: {
  entryId: string;
  nom: string;
  onClose: () => void;
  position: { rang: number; total: number } | null;
  precedent: P | null;
  suivant: P | null;
  aller: (p: P) => void;
  variante?: "fiche" | "medias";
}) {
  const router = useRouter();
  const seulementMedias = variante === "medias";
  const [fiche, setFiche] = useState<FicheRapide | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  // Change à chaque rechargement demandé (après un rappel envoyé) : la fiche est relue.
  const [version, setVersion] = useState(0);
  const [enCours, startTransition] = useTransition();
  const [notes, setNotes] = useState("");
  const [notesEnregistrees, setNotesEnregistrees] = useState(false);
  const [modifie, setModifie] = useState(false);
  // Une vidéo ou une photo passée en « Visible » / « Pas visible » : la page Casting le compte sur la carte.
  const [visibiliteChangee, setVisibiliteChangee] = useState(false);
  // Passage à une autre personne avec les flèches : la fiche repart de zéro (chargement, note, message d'erreur).
  const [affiche, setAffiche] = useState(entryId);
  // « ↪ Envoyer ailleurs » ouvert, avec ce qui est coché au départ (la vidéo ou la photo cliquée ; rien = tout).
  const [envoi, setEnvoi] = useState<{ videos?: string[]; photos?: string[] } | null>(null);
  const { confirmer, fenetre } = useConfirmation();
  if (affiche !== entryId) {
    setAffiche(entryId);
    setEnvoi(null);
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
    // Vue globale : ce qui a changé dans la fiche se voit dans la liste en la refermant. Page Casting : chaque action
    // relit déjà la page, sauf « Visible / Pas visible » d'un média (compté sur la carte), relu une fois ici.
    if (seulementMedias ? visibiliteChangee : modifie) router.refresh();
  }

  // `relire` : la fiche est relue après l'enregistrement (la vignette du lien réal peut avoir changé).
  function agir(action: () => Promise<{ error?: string }>, local: (f: FicheRapide) => FicheRapide, relire = false) {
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
      } else if (relire) recharger();
    });
  }

  const changerStatut = (statut: BookingStatut) =>
    agir(() => updateCastingEntryStatut(entryId, statut), (f) => ({ ...f, statut }));
  const montrerAuReel = (visible: boolean) =>
    agir(() => updateCastingEntryVisiblePartage(entryId, visible), (f) => ({ ...f, visibleReel: visible }));
  // 👁️ Visible / 🙈 Pas visible : ce média sur le lien réal ou pas (rien n'est supprimé).
  const montrerMedia = (m: MediaFiche, visible: boolean) => {
    if (m.surLienReel === visible) return;
    setVisibiliteChangee(true);
    agir(
      () => basculerMediaReel(entryId, m.cle, !visible),
      (f) => ({ ...f, medias: f.medias.map((x) => (x.cle === m.cle ? { ...x, surLienReel: visible } : x)) }),
      m.type === "photo"
    );
  };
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
  // 🗑 Supprimer une vidéo, ou une photo envoyée pour le rôle, après confirmation : effacée pour de bon, comme depuis la
  // carte dépliée d'avant. Les photos de sa fiche ne se suppriment pas d'ici (seulement « Pas visible »).
  async function supprimer(m: MediaFiche) {
    const video = m.type === "video";
    const ok = await confirmer({
      titre: video ? `Supprimer la vidéo « ${m.label} » ?` : "Supprimer cette photo ?",
      detail: video ? "Elle est effacée de la selftape de ce profil." : "Elle est effacée des photos envoyées pour ce rôle.",
    });
    if (!ok) return;
    agir(
      async () => {
        if (!video) return deleteCastingPhoto(m.photoId!);
        try {
          await removeCastingVideo(entryId, m.path!);
          return {};
        } catch {
          return { error: "La vidéo n'a pas pu être supprimée : réessaie." };
        }
      },
      (f) => ({ ...f, medias: f.medias.filter((x) => x.cle !== m.cle) }),
      !video
    );
  }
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
  // Photos que le rôle demande et qu'on n'a pas encore (« Portrait », « En pied »…) : une case pour chacune.
  const manquantes = (fiche?.role.photoLabels ?? []).filter((l) => !photos.some((p) => p.duRole && p.label === l));

  return (
    <Modale
      titre={fiche?.nom ?? nom}
      sousTitre={fiche ? `${seulementMedias ? "🎬 Vidéos et photos · " : ""}Rôle : ${fiche.role.nom}` : "Chargement…"}
      onClose={fermer}
      large={!seulementMedias}
      tresLarge={seulementMedias}
    >
      <span ref={repere} hidden />
      {fenetre}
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
          {!seulementMedias && (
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
          )}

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
                  ? "Le·la réal voit ce profil, avec les vidéos et photos marquées « 👁️ Visible » ci-dessous."
                  : "Le·la réal ne voit pas ce profil. Ce qui est marqué « 👁️ Visible » ci-dessous apparaîtra quand tu le montreras."}
            </p>
            {seulementMedias && (
              <p className="text-xs">
                Sous chaque vidéo et chaque photo : <strong>👁️ Visible</strong>, le·la réal la voit sur le lien ;{" "}
                <strong>🙈 Pas visible</strong>, elle reste ici sans lui être montrée. Rien n&apos;est supprimé.
              </p>
            )}
          </section>

          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold">Vidéos · {videos.length}</h3>
            <div className="sm:max-w-sm">
              <AddVideoButton key={entryId} entryId={entryId} onAjout={apresAjout} />
            </div>
            {videosEnvoyables.length + photosEnvoyables.length > 0 && (
              <button
                type="button"
                onClick={() => setEnvoi({})}
                title="Vidéos ou photos sur la mauvaise carte : les envoyer vers un autre de ses rôles ou un autre profil"
                className="self-start rounded-full border-2 border-border-strong px-3 py-1 text-sm font-semibold hover:border-text"
              >
                ↪ Envoyer des vidéos / photos vers une autre carte
              </button>
            )}
            {envoi && fiche && (
              <EnvoyerMedias
                entryId={entryId}
                nom={fiche.nom}
                videos={videosEnvoyables}
                photos={photosEnvoyables}
                depart={envoi}
                onClose={() => setEnvoi(null)}
                onFait={apresAjout}
              />
            )}
            {videos.length === 0 ? (
              <p className="text-sm text-text-muted">Aucune vidéo pour ce rôle.</p>
            ) : (
              <div className={cn("grid gap-3 sm:grid-cols-2", seulementMedias && "lg:grid-cols-3")}>
                {videos.map((v, i) => (
                  <figure key={v.cle} className="flex flex-col gap-1.5">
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
                          className={PETIT_BOUTON}
                        >
                          ← Avant
                        </button>
                        <button
                          type="button"
                          disabled={enCours || i === videos.length - 1}
                          onClick={() => deplacerVideo(v, 1)}
                          aria-label={`Mettre « ${v.label} » après`}
                          className={PETIT_BOUTON}
                        >
                          Après →
                        </button>
                      </span>
                    )}
                    <video
                      src={v.url}
                      controls
                      preload="metadata"
                      playsInline
                      className={cn("aspect-video w-full rounded-xl bg-black", !v.surLienReel && "opacity-50")}
                    />
                    <figcaption className="flex flex-col gap-1.5 text-xs">
                      <NomVideo key={v.label} media={v} disabled={enCours} onRenommer={(label) => renommerVideo(v, label)} />
                      <ChoixLien media={v} disabled={enCours} onChoisir={(visible) => montrerMedia(v, visible)} />
                      {v.path && (
                        <span className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEnvoi({ videos: [v.path!] })}
                            title="Envoyer cette vidéo vers une autre carte (autre rôle ou autre profil)"
                            className={PETIT_BOUTON}
                          >
                            ↪ Envoyer ailleurs
                          </button>
                          <button type="button" disabled={enCours} onClick={() => supprimer(v)} className={PETIT_BOUTON}>
                            🗑 Supprimer
                          </button>
                        </span>
                      )}
                    </figcaption>
                  </figure>
                ))}
              </div>
            )}
          </section>

          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold">Photos · {photos.length}</h3>
            <div className="flex flex-wrap items-start gap-2">
              <AjoutPhotoLibre key={entryId} entryId={entryId} onAjout={apresAjout} />
              <ReprisePhoto
                key={`reprise-${entryId}`}
                entryId={entryId}
                label="Photo"
                titreBouton="📂 Ajouter une photo de son profil ou de sa candidature"
                onAjout={apresAjout}
              />
            </div>
            {manquantes.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <p className="text-xs font-semibold">Demandées pour le rôle, pas encore là :</p>
                <div className={cn("grid grid-cols-3 gap-3 sm:grid-cols-4", seulementMedias && "lg:grid-cols-6")}>
                  {manquantes.map((label) => (
                    <PhotoUploadSlot key={`${entryId}-${label}`} entryId={entryId} label={label} onAjout={apresAjout} />
                  ))}
                </div>
              </div>
            )}
            {photos.length === 0 ? (
              <p className="text-sm text-text-muted">Aucune photo.</p>
            ) : (
              <div className={cn("grid grid-cols-2 gap-3 sm:grid-cols-3", seulementMedias && "lg:grid-cols-5")}>
                {photos.map((p, i) => (
                  <figure key={p.cle} className="flex flex-col gap-1">
                    {/* Clic ou 🔍 : la photo en grand sur la page (← → pour les autres, Échap pour revenir), plus d'onglet. */}
                    <div className="relative aspect-[3/4] overflow-hidden rounded-xl bg-ink-raised-2">
                      <ZoomableImage
                        src={p.url}
                        alt={p.label}
                        sizes="200px"
                        imgClassName={cn("object-cover", !p.surLienReel && "opacity-50")}
                        gallery={photos.map((x) => ({ src: x.url, alt: x.label }))}
                        index={i}
                      />
                      {p.photoId && p.photoId === fiche.vignetteReelId && (
                        <span className="pointer-events-none absolute left-1.5 top-1.5 rounded-full border border-text bg-ink px-2 py-0.5 text-[11px] font-semibold text-text">
                          ⭐ Vignette du lien réal
                        </span>
                      )}
                      {!p.surLienReel && (
                        <span className="pointer-events-none absolute bottom-1.5 left-1.5 rounded-full border border-text bg-ink px-2 py-0.5 text-[11px] font-semibold text-text">
                          🙈 Pas visible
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
                      <span className="truncate">
                        {p.label}
                        {!p.duRole && <span className="text-text-muted"> · de sa fiche</span>}
                      </span>
                      <ChoixLien media={p} disabled={enCours} onChoisir={(visible) => montrerMedia(p, visible)} />
                      {p.photoId && p.photoId !== fiche.vignetteReelId && (
                        <button
                          type="button"
                          disabled={enCours}
                          onClick={() => choisirVignette(p)}
                          title="Cette photo devient la vignette du profil sur le lien réal"
                          className={cn("self-start", PETIT_BOUTON)}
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
                            className={PETIT_BOUTON}
                          >
                            ← Avant
                          </button>
                          <button
                            type="button"
                            disabled={enCours || i === photos.length - 1}
                            onClick={() => deplacerPhoto(p, 1)}
                            aria-label={`Mettre la photo ${i + 1} après`}
                            className={PETIT_BOUTON}
                          >
                            Après →
                          </button>
                        </span>
                      )}
                      {p.duRole && p.photoId && (
                        <span className="flex flex-wrap items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setEnvoi({ photos: [p.photoId!] })}
                            title="Envoyer cette photo vers une autre carte (autre rôle ou autre profil)"
                            className={PETIT_BOUTON}
                          >
                            ↪ Envoyer ailleurs
                          </button>
                          <button type="button" disabled={enCours} onClick={() => supprimer(p)} className={PETIT_BOUTON}>
                            🗑 Supprimer
                          </button>
                        </span>
                      )}
                    </figcaption>
                  </figure>
                ))}
              </div>
            )}
          </section>

          {!seulementMedias && (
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
          )}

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

// 👁️ Visible / 🙈 Pas visible (17/12/2026, demande de Loïc : « dire ça c'est visible, ça c'est pas visible ») : ce que
// le·la réal voit de ce média sur le lien, rien n'est supprimé. Le ✓ du choix en cours vient du style du site
// (aria-pressed), et le texte dit l'état : jamais la couleur seule.
function ChoixLien({ media, disabled, onChoisir }: { media: MediaFiche; disabled?: boolean; onChoisir: (visible: boolean) => void }) {
  const video = media.type === "video";
  return (
    <span role="group" aria-label={`${media.label} : visible par le·la réal ?`} className="flex flex-wrap gap-1">
      {([true, false] as const).map((visible) => {
        const actif = media.surLienReel === visible;
        return (
          <button
            key={String(visible)}
            type="button"
            aria-pressed={actif}
            disabled={disabled}
            onClick={() => onChoisir(visible)}
            title={
              visible
                ? `Le·la réal voit ${video ? "cette vidéo" : "cette photo"} sur le lien`
                : `${video ? "Cette vidéo" : "Cette photo"} n'est pas montrée au réal (rien n'est supprimé)`
            }
            className={cn(
              "rounded-full border px-2.5 py-0.5 font-semibold disabled:opacity-60",
              actif ? "border-text bg-text text-ink" : "border-border-strong text-text hover:border-text"
            )}
          >
            {visible ? "👁️ Visible" : "🙈 Pas visible"}
          </button>
        );
      })}
    </span>
  );
}
