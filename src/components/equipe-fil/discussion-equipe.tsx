"use client";

import { memo, useEffect, useRef, useState } from "react";
import { useNouveaux } from "@/components/ui/use-nouveaux";
import { cn } from "@/lib/cn";
import { AvatarPresence } from "@/components/equipe/avatar-presence";
import { signalerSaisie } from "@/lib/releve-client";
import { refusPiece, typeVocal, type PieceAEnvoyer } from "@/lib/equipe-fil/envoi-piece";
import {
  REACTIONS,
  SAISIE_SIGNAL_MS,
  TEXTE_MAX,
  VOCAL_MAX_S,
  dureeCourte,
  phraseSaisie,
  phraseVu,
  quandCourt,
  typeSimple,
  type MessageEquipe,
  type VuPar,
} from "@/lib/equipe-fil/activite";

// Discussion de la fenêtre d'équipe, en deux morceaux séparés (13/12/2026, Loïc : « la vitesse, là c'est saccadé quand
// on écrit ») : la liste des messages, qui ne se redessine que quand un message ou une réaction change, et la zone de
// saisie, seule à se redessiner à chaque lettre tapée. Avant, chaque lettre redessinait toute la fenêtre (liste et
// photos comprises).

// Téléphone : pastilles plus hautes, pour le doigt (rien ne change sur ordinateur).
const PASTILLE = "rounded-full border px-2 py-0.5 text-xs font-semibold leading-5 transition-colors max-sm:px-3 max-sm:py-1.5 max-sm:text-sm";

// Le petit « 🙂＋ » posé sur le coin de chaque bulle : plus discret que les réactions déjà données.
const PASTILLE_REAGIR = "rounded-full border px-1.5 text-[11px] font-semibold leading-5 transition-colors max-sm:px-3 max-sm:py-1.5 max-sm:text-sm";

export const ListeMessages = memo(function ListeMessages({
  messages,
  ecrivent,
  vuPar,
  nomDuFil,
  reagir,
}: {
  messages: MessageEquipe[];
  ecrivent: string[];
  vuPar: VuPar | null;
  nomDuFil: string;
  reagir: (id: string, emoji: string) => void;
}) {
  const liste = useRef<HTMLDivElement>(null);
  // Message dont la rangée d'emojis est dépliée (une seule à la fois).
  const [choixOuvert, setChoixOuvert] = useState<string | null>(null);
  const dernierId = messages.length > 0 ? messages[messages.length - 1].id : null;
  const saisie = phraseSaisie(ecrivent);
  // Bulles arrivées pendant que la fenêtre est ouverte : elles montent du bas. Un changement de conversation remplace
  // toute la liste : au-delà de trois d'un coup, ce n'est pas une arrivée, rien ne bouge.
  const arrives = useNouveaux(messages.map((m) => m.id));
  // Mon propre message bouge une seule fois, quand je l'envoie (bulle « envoi… ») : la bulle définitive qui la remplace
  // ensuite ne rejoue rien.
  const arrivee = (m: MessageEquipe) => arrives.size <= 3 && arrives.has(m.id) && (!m.deMoi || !!m.enAttente);

  // Toujours calée sur le dernier message quand il en arrive un (ou que quelqu'un se met à écrire) ; une réaction
  // posée plus haut ne fait pas descendre la liste sous les doigts.
  useEffect(() => {
    if (liste.current) liste.current.scrollTop = liste.current.scrollHeight;
  }, [dernierId, saisie]);

  return (
    <div ref={liste} className="flex flex-1 flex-col gap-3 overflow-y-auto p-3" aria-live="polite">
      {messages.length === 0 ? (
        <p className="m-auto text-center text-sm text-text-muted">
          Aucun message dans « {nomDuFil} ».<br />Écris le premier.
        </p>
      ) : (
        messages.map((m) => (
          <div key={m.id} className={cn("flex max-w-[88%] flex-col gap-0.5", m.deMoi ? "self-end items-end" : "self-start items-start", arrivee(m) && "message-arrive", arrivee(m) && m.deMoi && "de-moi")}>
            <span className="flex items-center gap-1.5 text-xs font-semibold text-text">
              {/* La petite tête de la personne (ses initiales si elle n'a pas de photo), à côté de son nom. */}
              <AvatarPresence avatarUrl={m.photo} nom={m.auteur} email={null} online={false} size={24} />
              <span>
                {m.deMoi ? "Toi" : m.auteur}{" "}
                <span className="font-normal text-text-muted">· {m.enAttente ? "envoi…" : quandCourt(m.le)}</span>
              </span>
            </span>
            {m.piece?.genre === "vocal" && (
              // Vocal : le son n'est demandé au serveur qu'au moment où on appuie sur lecture.
              <div className={cn("flex flex-col gap-1 rounded-2xl border-2 px-3 py-2", m.deMoi ? "border-text bg-ink-raised-2" : "border-border-strong bg-ink-raised")}>
                <span className="text-xs font-semibold text-text">🎤 Message vocal{m.piece.duree ? ` · ${dureeCourte(m.piece.duree)}` : ""}</span>
                <audio controls preload="none" src={`/api/equipe/piece/${m.id}`} aria-label={`Message vocal de ${m.deMoi ? "toi" : m.auteur}`} className="h-9 w-56 max-w-full" />
              </div>
            )}
            {m.piece?.genre === "image" && (
              <a href={`/api/equipe/piece/${m.id}`} target="_blank" rel="noreferrer" title="Ouvrir l'image en grand" className="block">
                {/* eslint-disable-next-line @next/next/no-img-element -- image ou GIF animé du chat (adresse signée), à ne pas retraiter */}
                <img
                  src={`/api/equipe/piece/${m.id}`}
                  alt={`Image envoyée par ${m.deMoi ? "toi" : m.auteur}`}
                  loading="lazy"
                  className="max-h-56 max-w-full rounded-xl border-2 border-border-strong"
                />
              </a>
            )}
            {m.texte && (
              <p
                className={cn(
                  "whitespace-pre-wrap break-words rounded-2xl border-2 px-3 py-2 text-sm",
                  m.deMoi ? "border-text bg-ink-raised-2" : "border-border-strong bg-ink-raised",
                  m.enAttente && "opacity-70"
                )}
              >
                {m.texte}
              </p>
            )}
            {!m.enAttente && (
              // Réactions posées SUR la bulle, à cheval sur son bord du bas (13/12/2026, Loïc : « sur la bulle, pas en
              // dessous, ça prend trop de place »). Sans réaction, le petit « 🙂＋ » ne prend aucune hauteur.
              <div
                className={cn(
                  "relative z-[1] -mt-2.5 flex flex-wrap items-center gap-1 px-2",
                  m.deMoi && "justify-end",
                  m.reactions.length === 0 && choixOuvert !== m.id && "-mb-2.5"
                )}
              >
                {m.reactions.map((r) => (
                  <button
                    key={r.emoji}
                    type="button"
                    data-forme="libre"
                    data-reaction={`${m.id}:${r.emoji}`}
                    aria-pressed={r.moi}
                    title={r.qui.join(", ")}
                    aria-label={`${r.emoji} ${r.nb} : ${r.qui.join(", ")}. ${r.moi ? "Retirer ta réaction" : "Réagir aussi"}`}
                    onClick={() => reagir(m.id, r.emoji)}
                    // Ma réaction : fond plein et contour noir épais (jamais la couleur seule), les noms au survol.
                    className={cn(PASTILLE, r.moi ? "border-2 border-text bg-coral text-ink" : "border-border-strong bg-ink text-text hover:border-text")}
                  >
                    {r.emoji} {r.nb}
                  </button>
                ))}
                <button
                  type="button"
                  aria-expanded={choixOuvert === m.id}
                  aria-label="Réagir à ce message"
                  title="Réagir"
                  onClick={() => setChoixOuvert(choixOuvert === m.id ? null : m.id)}
                  className={cn(PASTILLE_REAGIR, "border-border-strong bg-ink text-text hover:border-text")}
                >
                  {choixOuvert === m.id ? "✕" : "🙂＋"}
                </button>
                {choixOuvert === m.id &&
                  REACTIONS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      aria-label={`Réagir avec ${emoji}`}
                      onClick={() => {
                        reagir(m.id, emoji);
                        setChoixOuvert(null);
                      }}
                      className={cn(PASTILLE, "border-border-strong bg-ink text-base hover:border-text")}
                    >
                      {emoji}
                    </button>
                  ))}
              </div>
            )}
            {vuPar?.id === m.id && (
              // Sous mon dernier message : qui a ouvert la discussion depuis (les noms en toutes lettres).
              <span className="mt-1 text-[11px] font-semibold text-text-muted" title={vuPar.noms.join(", ") || undefined}>
                {phraseVu(vuPar.noms)}
              </span>
            )}
          </div>
        ))
      )}
      {saisie && (
        // « Marie KERJEAN écrit » : le texte dit tout, les trois points ne font qu'animer la bulle.
        <p className="flex items-center gap-1 self-start rounded-2xl border-2 border-border-strong bg-ink-raised px-3 py-1.5 text-xs font-semibold text-text">
          {saisie}
          <span className="points-envoi" aria-hidden="true">
            <span>.</span>
            <span>.</span>
            <span>.</span>
          </span>
        </p>
      )}
    </div>
  );
});

const BOUTON_PIECE = "rounded-full border-2 border-border-strong bg-ink px-3 py-1 text-xs font-semibold text-text transition-colors hover:border-text disabled:opacity-50 max-sm:px-4 max-sm:py-2 max-sm:text-sm";

export function SaisieMessage({
  cle,
  nomDuFil,
  erreur,
  envoyer,
}: {
  cle: string;
  nomDuFil: string;
  erreur: string | null;
  // Rend false si le message n'est pas parti : le texte est alors remis dans la zone de saisie.
  envoyer: (texte: string, piece?: PieceAEnvoyer) => Promise<boolean>;
}) {
  const [texte, setTexte] = useState("");
  const dernierSignal = useRef(0);
  // Image ou GIF choisi (ou collé), montré en vignette au-dessus de la zone de saisie jusqu'à l'envoi.
  const [image, setImage] = useState<{ fichier: File; apercu: string } | null>(null);
  const [refus, setRefus] = useState<string | null>(null);
  // Vocal en cours d'enregistrement : secondes écoulées. null : pas d'enregistrement.
  const [vocal, setVocal] = useState<number | null>(null);
  const enregistreur = useRef<{ arreter: (envoyerAussi: boolean) => void } | null>(null);
  const choixImage = useRef<HTMLInputElement>(null);

  // Fenêtre repliée ou page quittée pendant un enregistrement : le micro est relâché, rien n'est envoyé.
  useEffect(() => () => enregistreur.current?.arreter(false), []);
  useEffect(() => {
    const apercu = image?.apercu;
    return () => {
      if (apercu) URL.revokeObjectURL(apercu);
    };
  }, [image]);

  function surFrappe(valeur: string) {
    setTexte(valeur);
    // « En train d'écrire » : signalé au plus toutes les 2,5 secondes, jamais pour une zone vide.
    if (valeur.trim() && Date.now() - dernierSignal.current > SAISIE_SIGNAL_MS) {
      dernierSignal.current = Date.now();
      void signalerSaisie(cle);
    }
  }

  function choisirImage(fichier: File | null | undefined) {
    if (!fichier) return;
    const motif = refusPiece(fichier) ?? (typeSimple(fichier.type).startsWith("image/") ? null : "Choisis une image ou un GIF.");
    setRefus(motif);
    if (!motif) setImage({ fichier, apercu: URL.createObjectURL(fichier) });
  }

  async function partir() {
    const propre = texte.trim();
    const jointe = image;
    if (!propre && !jointe) return;
    // La zone se vide tout de suite : on peut déjà écrire la suite pendant que le message part.
    setTexte("");
    setImage(null);
    setRefus(null);
    dernierSignal.current = 0;
    const parti = await envoyer(propre, jointe ? { fichier: jointe.fichier, genre: "image" } : undefined);
    if (!parti) {
      setTexte((actuel) => (actuel ? actuel : propre));
      if (jointe) setImage((actuelle) => actuelle ?? { fichier: jointe.fichier, apercu: URL.createObjectURL(jointe.fichier) });
    }
  }

  // Vocal : le navigateur demande le micro, on enregistre, « Arrêter et envoyer » le fait partir. 2 minutes au plus.
  async function enregistrer() {
    const type = typeVocal();
    if (type === null) {
      setRefus("Ce navigateur ne sait pas enregistrer de vocal.");
      return;
    }
    setRefus(null);
    let flux: MediaStream;
    try {
      flux = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setRefus("Micro refusé : autorise le micro pour ce site dans ton navigateur, puis réessaie.");
      return;
    }
    const appareil = new MediaRecorder(flux, { mimeType: type });
    const morceaux: Blob[] = [];
    const debut = Date.now();
    let aEnvoyer = false;
    const horloge = setInterval(() => {
      const secondes = Math.floor((Date.now() - debut) / 1000);
      setVocal(secondes);
      if (secondes >= VOCAL_MAX_S) enregistreur.current?.arreter(true);
    }, 250);
    appareil.ondataavailable = (e) => {
      if (e.data.size > 0) morceaux.push(e.data);
    };
    appareil.onstop = () => {
      clearInterval(horloge);
      flux.getTracks().forEach((piste) => piste.stop());
      enregistreur.current = null;
      setVocal(null);
      if (!aEnvoyer) return;
      const fichier = new Blob(morceaux, { type: typeSimple(appareil.mimeType || type) });
      const duree = Math.max(1, Math.round((Date.now() - debut) / 1000));
      if (fichier.size === 0) {
        setRefus("Rien n'a été enregistré. Réessaie.");
        return;
      }
      void envoyer("", { fichier, genre: "vocal", duree });
    };
    enregistreur.current = {
      arreter: (envoyerAussi) => {
        aEnvoyer = envoyerAussi;
        if (appareil.state !== "inactive") appareil.stop();
      },
    };
    setVocal(0);
    appareil.start();
  }

  return (
    <form
      className="flex flex-col gap-2 border-t-2 border-border-strong p-3"
      onSubmit={(e) => {
        e.preventDefault();
        void partir();
      }}
    >
      {(erreur || refus) && <p role="alert" className="text-sm font-semibold text-text">⚠️ {refus ?? erreur}</p>}
      {vocal !== null ? (
        // Enregistrement en cours : dit en toutes lettres, avec le temps écoulé (jamais un simple point rouge).
        <div className="flex flex-wrap items-center gap-2" role="status">
          <span className="text-sm font-semibold text-text">🎤 Enregistrement en cours · {dureeCourte(vocal)}</span>
          <button type="button" onClick={() => enregistreur.current?.arreter(true)} className="rounded-full border-2 border-text bg-text px-3 py-1.5 text-sm font-semibold text-ink">
            ■ Arrêter et envoyer
          </button>
          <button type="button" onClick={() => enregistreur.current?.arreter(false)} className={BOUTON_PIECE}>
            ✕ Annuler
          </button>
        </div>
      ) : (
        <>
          {image && (
            <div className="flex items-center gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element -- aperçu local du fichier choisi */}
              <img src={image.apercu} alt="Image à envoyer" className="h-14 w-14 rounded-lg border-2 border-border-strong object-cover" />
              <span className="min-w-0 flex-1 truncate text-xs text-text-muted">{image.fichier.name || "Image collée"}</span>
              <button type="button" onClick={() => setImage(null)} className={BOUTON_PIECE}>
                Retirer
              </button>
            </div>
          )}
          <div className="flex items-end gap-2">
            <textarea
              value={texte}
              onChange={(e) => surFrappe(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void partir();
                }
              }}
              onPaste={(e) => {
                // Image ou GIF copié puis collé dans la zone : il devient la pièce du message.
                const collee = [...e.clipboardData.files].find((f) => f.type.startsWith("image/"));
                if (collee) {
                  e.preventDefault();
                  choisirImage(collee);
                }
              }}
              rows={2}
              maxLength={TEXTE_MAX}
              aria-label={`Message pour « ${nomDuFil} »`}
              placeholder={`Écrire dans « ${nomDuFil} »…`}
              className="min-w-0 flex-1 resize-none rounded-xl border-2 border-border-strong bg-ink px-3 py-2 text-sm text-text"
            />
            <button
              type="submit"
              disabled={!texte.trim() && !image}
              className="rounded-full border-2 border-text bg-text px-4 py-2 text-sm font-semibold text-ink disabled:opacity-50"
            >
              Envoyer
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={() => void enregistrer()} className={BOUTON_PIECE}>
              🎤 Vocal
            </button>
            <button type="button" onClick={() => choixImage.current?.click()} className={BOUTON_PIECE}>
              🖼️ Image ou GIF
            </button>
            <input
              ref={choixImage}
              type="file"
              accept="image/gif,image/png,image/jpeg,image/webp"
              className="sr-only"
              tabIndex={-1}
              aria-hidden="true"
              onChange={(e) => {
                choisirImage(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </div>
        </>
      )}
    </form>
  );
}
