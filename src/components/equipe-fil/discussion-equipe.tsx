"use client";

import { memo, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { AvatarPresence } from "@/components/equipe/avatar-presence";
import { signalerSaisie } from "@/lib/releve-client";
import { REACTIONS, SAISIE_SIGNAL_MS, TEXTE_MAX, phraseSaisie, quandCourt, type MessageEquipe } from "@/lib/equipe-fil/activite";

// Discussion de la fenêtre d'équipe, en deux morceaux séparés (13/12/2026, Loïc : « la vitesse, là c'est saccadé quand
// on écrit ») : la liste des messages, qui ne se redessine que quand un message ou une réaction change, et la zone de
// saisie, seule à se redessiner à chaque lettre tapée. Avant, chaque lettre redessinait toute la fenêtre (liste et
// photos comprises).

// Téléphone : pastilles plus hautes, pour le doigt (rien ne change sur ordinateur).
const PASTILLE = "rounded-full border px-2 py-0.5 text-xs font-semibold leading-5 transition-colors max-sm:px-3 max-sm:py-1.5 max-sm:text-sm";

export const ListeMessages = memo(function ListeMessages({
  messages,
  ecrivent,
  nomDuFil,
  reagir,
}: {
  messages: MessageEquipe[];
  ecrivent: string[];
  nomDuFil: string;
  reagir: (id: string, emoji: string) => void;
}) {
  const liste = useRef<HTMLDivElement>(null);
  // Message dont la rangée d'emojis est dépliée (une seule à la fois).
  const [choixOuvert, setChoixOuvert] = useState<string | null>(null);
  const dernierId = messages.length > 0 ? messages[messages.length - 1].id : null;
  const saisie = phraseSaisie(ecrivent);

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
          <div key={m.id} className={cn("flex max-w-[88%] flex-col gap-0.5", m.deMoi ? "self-end items-end" : "self-start items-start")}>
            <span className="flex items-center gap-1.5 text-xs font-semibold text-text">
              {/* La petite tête de la personne (ses initiales si elle n'a pas de photo), à côté de son nom. */}
              <AvatarPresence avatarUrl={m.photo} nom={m.auteur} email={null} online={false} size={24} />
              <span>
                {m.deMoi ? "Toi" : m.auteur}{" "}
                <span className="font-normal text-text-muted">· {m.enAttente ? "envoi…" : quandCourt(m.le)}</span>
              </span>
            </span>
            <p
              className={cn(
                "whitespace-pre-wrap break-words rounded-2xl border-2 px-3 py-2 text-sm",
                m.deMoi ? "border-text bg-ink-raised-2" : "border-border-strong bg-ink-raised",
                m.enAttente && "opacity-70"
              )}
            >
              {m.texte}
            </p>
            {!m.enAttente && (
              <div className={cn("flex flex-wrap items-center gap-1", m.deMoi && "justify-end")}>
                {m.reactions.map((r) => (
                  <button
                    key={r.emoji}
                    type="button"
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
                  className={cn(PASTILLE, "border-border-strong bg-ink text-text hover:border-text")}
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
  envoyer: (texte: string) => Promise<boolean>;
}) {
  const [texte, setTexte] = useState("");
  const dernierSignal = useRef(0);

  function surFrappe(valeur: string) {
    setTexte(valeur);
    // « En train d'écrire » : signalé au plus toutes les 2,5 secondes, jamais pour une zone vide.
    if (valeur.trim() && Date.now() - dernierSignal.current > SAISIE_SIGNAL_MS) {
      dernierSignal.current = Date.now();
      void signalerSaisie(cle);
    }
  }

  async function partir() {
    const propre = texte.trim();
    if (!propre) return;
    // La zone se vide tout de suite : on peut déjà écrire la suite pendant que le message part.
    setTexte("");
    dernierSignal.current = 0;
    const parti = await envoyer(propre);
    if (!parti) setTexte((actuel) => (actuel ? actuel : propre));
  }

  return (
    <form
      className="flex flex-col gap-2 border-t-2 border-border-strong p-3"
      onSubmit={(e) => {
        e.preventDefault();
        void partir();
      }}
    >
      {erreur && <p role="alert" className="text-sm font-semibold text-text">⚠️ {erreur}</p>}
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
          rows={2}
          maxLength={TEXTE_MAX}
          aria-label={`Message pour « ${nomDuFil} »`}
          placeholder={`Écrire dans « ${nomDuFil} »…`}
          className="min-w-0 flex-1 resize-none rounded-xl border-2 border-border-strong bg-ink px-3 py-2 text-sm text-text"
        />
        <button
          type="submit"
          disabled={!texte.trim()}
          className="rounded-full border-2 border-text bg-text px-4 py-2 text-sm font-semibold text-ink disabled:opacity-50"
        >
          Envoyer
        </button>
      </div>
    </form>
  );
}
