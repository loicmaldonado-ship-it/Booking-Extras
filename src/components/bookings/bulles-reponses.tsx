"use client";

import { useState, type ReactNode } from "react";
import { Modale } from "@/components/ui/modale";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/card";
import { Textarea } from "@/components/ui/field";
import { MenuStatut } from "@/components/ui/menu-statut";
import { STATUTS, type BookingStatut } from "@/lib/bookings/types";
import { ReponsesPretes } from "@/components/bookings/reponses-pretes";
import { ajouterPhrase } from "@/lib/bookings/reponses-pretes-regles";
import { extraitReponse, texteSansCitation } from "@/lib/bookings/reponses";
import type { InboxReply } from "@/lib/email/inbox";
import { formatDateTime } from "@/lib/format-date";
import { cn } from "@/lib/cn";

function initiales(nom: string) {
  return nom.split(/\s+/).filter(Boolean).slice(0, 2).map((m) => m[0]?.toUpperCase() ?? "").join("");
}

function Indice({ sentiment }: { sentiment: InboxReply["sentiment"] }) {
  if (sentiment === "positif") return <Badge tone="turquoise">Semble positif</Badge>;
  if (sentiment === "negatif") return <Badge tone="danger">Semble négatif</Badge>;
  return null;
}

// Bulle au-dessus de la carte d'une personne qui a répondu : le début de sa dernière réponse. Un clic ouvre la fenêtre
// pour tout lire et traiter. Remplace la grande liste « N réponses à traiter » du haut de page.
export function BulleReponses({
  nom,
  reponses,
  onOuvrir,
  enLigne = false,
}: {
  nom: string;
  reponses: InboxReply[];
  onOuvrir: () => void;
  // Vue en liste : petite bulle sous le nom, sans la pointe vers la carte.
  enLigne?: boolean;
}) {
  const derniere = reponses[reponses.length - 1];
  if (!derniere) return null;
  const autres = reponses.length - 1;
  return (
    <button
      type="button"
      onClick={onOuvrir}
      aria-label={`${reponses.length > 1 ? `${reponses.length} réponses` : "Réponse"} de ${nom} à traiter : lire`}
      className={cn(
        "bulle-reponse relative rounded-2xl border-2 border-border-strong bg-ink px-3 py-2 text-left text-xs font-medium text-text shadow-sm hover:border-text",
        enLigne ? "mt-1 max-w-xs" : "w-full"
      )}
    >
      <span className="line-clamp-2">💬 {extraitReponse(derniere.corps, enLigne ? 70 : 90)}</span>
      {(derniere.sentiment || autres > 0) && (
        <span className="mt-1 flex flex-wrap items-center gap-1 text-[11px] font-semibold">
          {derniere.sentiment === "positif" && <span>Semble positif</span>}
          {derniere.sentiment === "negatif" && <span>Semble négatif</span>}
          {autres > 0 && (
            <span>
              {derniere.sentiment ? "· " : ""}+ {autres} autre{autres > 1 ? "s" : ""} message{autres > 1 ? "s" : ""}
            </span>
          )}
        </span>
      )}
      {!enLigne && (
        <span aria-hidden className="absolute -bottom-[8px] left-6 h-3.5 w-3.5 rotate-45 border-b-2 border-r-2 border-border-strong bg-ink" />
      )}
    </button>
  );
}

// Fenêtre d'une personne : ses réponses en entier, ce qu'on en fait (statut, cases « Répondu »), une réponse si besoin,
// puis « ✓ Traité » qui retire la bulle et passe à la personne suivante.
export function FenetreReponses({
  nom,
  detail,
  photo,
  reponses,
  statut,
  onStatut,
  reponseBooking,
  onReponseBooking,
  convocationEnvoyee,
  reponseRecue,
  onReponseRecue,
  pending,
  autresPersonnes,
  onTraite,
  onSuivante,
  onRepondre,
  erreur,
  onClose,
}: {
  nom: string;
  detail: string;
  photo?: ReactNode;
  reponses: InboxReply[];
  statut: BookingStatut;
  onStatut: (statut: BookingStatut) => void;
  reponseBooking: boolean;
  onReponseBooking: (v: boolean) => void;
  convocationEnvoyee: boolean;
  reponseRecue: boolean;
  onReponseRecue: (v: boolean) => void;
  pending: boolean;
  // Personnes qui ont encore une réponse à traiter, sans compter celle-ci.
  autresPersonnes: number;
  onTraite: () => void;
  onSuivante: () => void;
  // Rend une erreur à afficher, ou rien quand le message est parti.
  onRepondre: (texte: string) => Promise<string | null>;
  erreur: string | null;
  onClose: () => void;
}) {
  const [texte, setTexte] = useState("");
  const [envoi, setEnvoi] = useState<{ enCours: boolean; info: string | null; erreur: string | null }>({ enCours: false, info: null, erreur: null });

  async function repondre() {
    const corps = texte.trim();
    if (!corps) return;
    setEnvoi({ enCours: true, info: null, erreur: null });
    const err = await onRepondre(corps);
    if (err) setEnvoi({ enCours: false, info: null, erreur: err });
    else {
      setTexte("");
      setEnvoi({ enCours: false, info: reponses.some((x) => x.parMail) ? "Réponse envoyée dans sa conversation." : "Réponse envoyée.", erreur: null });
    }
  }

  const occupe = pending || envoi.enCours;
  return (
    <Modale
      titre={
        // La photo à côté du nom : on sait tout de suite de qui on lit la réponse (18/12/2026, Loïc).
        <span className="flex items-center gap-3">
          {photo ?? (
            <span aria-hidden className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-border-strong bg-ink-raised-2 text-base font-semibold text-text-muted">
              {initiales(nom)}
            </span>
          )}
          <span className="flex min-w-0 flex-col">
            <span>💬 {nom}</span>
            <span className="text-sm font-normal text-text-muted">{detail}</span>
          </span>
        </span>
      }
      onClose={onClose}
      bloquee={envoi.enCours}
      large
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          {reponses.map((r) => {
            const propre = texteSansCitation(r.corps);
            const cite = propre.length < r.corps.trim().length;
            return (
              <div key={r.messageId} className="rounded-2xl border-2 border-border-strong bg-ink px-4 py-3">
                <div className="mb-1 flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                  {r.recuLe && <span>{formatDateTime(r.recuLe)}</span>}
                  {r.sujet && <span>« {r.sujet} »</span>}
                  <Indice sentiment={r.sentiment} />
                </div>
                <p className="whitespace-pre-wrap break-words text-sm">{propre}</p>
                {cite && (
                  <details className="mt-2 text-xs">
                    <summary className="cursor-pointer font-semibold">Voir le message auquel la personne répond</summary>
                    <p className="mt-1 whitespace-pre-wrap break-words text-text-muted">{r.corps.trim().slice(propre.length).trim()}</p>
                  </details>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex flex-col gap-2 rounded-2xl border border-border-strong bg-ink-raised px-4 py-3">
          <span className="text-sm font-semibold">Ce que tu en fais</span>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm">Statut :</span>
            <MenuStatut value={statut} options={STATUTS} disabled={occupe} onChange={onStatut} label={`Statut de ${nom}`} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={reponseBooking}
              disabled={occupe}
              onClick={() => onReponseBooking(!reponseBooking)}
              title="La personne a accepté la proposition de booking : elle passe en CONFIRMÉ"
              className={cn(
                "rounded-full border-2 px-3 py-1 text-xs font-semibold disabled:opacity-60",
                reponseBooking ? "border-turquoise bg-turquoise text-white" : "border-border-strong bg-ink text-text hover:border-text"
              )}
            >
              {reponseBooking ? "Répondu booking" : "Répondu booking → CONFIRMÉ"}
            </button>
            <button
              type="button"
              aria-pressed={reponseRecue}
              disabled={occupe || (!convocationEnvoyee && !reponseRecue)}
              onClick={() => onReponseRecue(!reponseRecue)}
              title={convocationEnvoyee ? "La personne a bien reçu sa convocation" : "La convocation n'est pas encore envoyée"}
              className={cn(
                "rounded-full border-2 px-3 py-1 text-xs font-semibold disabled:opacity-60",
                reponseRecue ? "border-yellow bg-yellow text-white" : "border-border-strong bg-ink text-text hover:border-text"
              )}
            >
              {convocationEnvoyee || reponseRecue ? "Répondu convocation (BIEN REÇU)" : "Convocation pas encore envoyée"}
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Lui répondre (facultatif)
            <Textarea
              value={texte}
              onChange={(e) => setTexte(e.target.value)}
              rows={3}
              placeholder={`Écrire à ${nom}…`}
              disabled={envoi.enCours}
            />
          </label>
          <ReponsesPretes disabled={envoi.enCours} onChoisir={(p) => setTexte((t) => ajouterPhrase(t, p))} />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="secondary" disabled={occupe || !texte.trim()} onClick={repondre}>
              {envoi.enCours ? "Envoi…" : "✉️ Envoyer ma réponse"}
            </Button>
            {envoi.info && <span className="text-sm font-semibold">{envoi.info}</span>}
            {envoi.erreur && <span className="text-sm text-danger">{envoi.erreur}</span>}
          </div>
          <p className="text-xs text-text-muted">
            {reponses.some((x) => x.parMail)
              ? "Elle part en réponse à son mail, dans la même conversation, avec son message recopié dessous."
              : "Sa réponse n'est pas arrivée par mail : la tienne part en nouveau mail."}
          </p>
        </div>

        {erreur && <p role="alert" className="text-sm text-danger">{erreur}</p>}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          <span className="text-sm">
            {autresPersonnes > 0
              ? `Encore ${autresPersonnes} personne${autresPersonnes > 1 ? "s" : ""} avec une réponse à traiter.`
              : "C'est la dernière réponse à traiter."}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {autresPersonnes > 0 && (
              <Button type="button" variant="ghost" disabled={occupe} onClick={onSuivante}>
                Plus tard, personne suivante →
              </Button>
            )}
            <Button type="button" disabled={occupe} onClick={onTraite}>
              {autresPersonnes > 0 ? "✓ Traité, personne suivante" : "✓ Traité"}
            </Button>
          </div>
        </div>
      </div>
    </Modale>
  );
}
