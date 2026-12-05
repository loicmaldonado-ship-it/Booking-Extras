"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { markMessageBienRecu } from "@/lib/candidats/actions";
import type { FigurantMessage } from "@/lib/candidats/types";
import { grouperMessagesEspacePerso } from "@/lib/candidats/messages-groupes";
import { formatDateTime } from "@/lib/format-date";

type ProjetInfo = { label: string; archive: boolean };

function Message({ m, pending, onAcknowledge }: { m: FigurantMessage; pending: boolean; onAcknowledge: (id: string) => void }) {
  return (
    <div
      className={
        m.sender === "staff"
          ? "flex flex-col gap-2 rounded-xl border border-border bg-ink-raised px-4 py-3"
          : "flex flex-col gap-2 rounded-xl border border-coral/40 bg-coral/10 px-4 py-3"
      }
    >
      <div className="flex items-center justify-between gap-2 text-xs text-text-muted">
        <span>{m.sender === "staff" ? "Booking Extras" : "Toi"}</span>
        <span>{formatDateTime(m.created_at)}</span>
      </div>
      {m.sujet && <p className="text-sm font-semibold">{m.sujet}</p>}
      <p className="whitespace-pre-wrap text-sm">{m.corps}</p>
      {m.sender === "staff" && (
        <label className="flex w-fit items-center gap-1.5 text-xs font-medium text-yellow">
          <input
            type="checkbox"
            checked={m.bien_recu}
            disabled={m.bien_recu || pending}
            onChange={() => onAcknowledge(m.id)}
            className="h-4 w-4 rounded border-border accent-yellow"
          />
          BIEN REÇU
        </label>
      )}
    </div>
  );
}

function PastilleACocher({ n }: { n: number }) {
  if (n === 0) return null;
  return (
    <span className="rounded-full bg-yellow/15 px-2 py-0.5 text-xs font-semibold text-yellow">
      {n} à cocher
    </span>
  );
}

const jour = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });

export function MessageThread({
  messages,
  projetInfoById = {},
}: {
  messages: FigurantMessage[];
  projetInfoById?: Record<string, ProjetInfo>;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function acknowledge(id: string) {
    startTransition(async () => {
      await markMessageBienRecu(id);
      router.refresh();
    });
  }

  const groupes = grouperMessagesEspacePerso(messages, projetInfoById);
  // Ouvertures calculées à l'arrivée seulement : cocher « BIEN REÇU » ne referme pas la boîte sous le doigt.
  const [ouverts] = useState(
    () => new Set(groupes.flatMap((g) => [...(g.ouvert ? [g.projetId ?? "general"] : []), ...g.types.filter((t) => t.ouvert).map((t) => `${g.projetId ?? "general"}:${t.value}`)]))
  );

  if (messages.length === 0) {
    return <p className="text-sm text-text-muted">Aucun message pour l&apos;instant.</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      {groupes.map((g) => (
        <details key={g.projetId ?? "general"} open={ouverts.has(g.projetId ?? "general")} className="group/projet rounded-xl border-2 border-border-strong bg-ink">
          <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 [&::-webkit-details-marker]:hidden">
            <span className="min-w-0 flex-1 text-base font-semibold">
              {g.label}
              {g.archive && <span className="ml-2 text-xs font-normal text-text-muted">(terminé)</span>}
            </span>
            <PastilleACocher n={g.nonLus} />
            <span className="text-xs text-text-muted">
              {g.total} message{g.total > 1 ? "s" : ""} · dernier le {jour(g.dernier)}
            </span>
            <span aria-hidden className="text-text-muted transition-transform group-open/projet:rotate-180">▾</span>
          </summary>
          <div className="flex flex-col gap-2 border-t border-border px-3 py-3">
            {g.types.map((t) => (
              <details key={t.value} open={ouverts.has(`${g.projetId ?? "general"}:${t.value}`)} className="group/type rounded-lg border border-border">
                <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 [&::-webkit-details-marker]:hidden">
                  <span className="min-w-0 flex-1 text-sm font-semibold">
                    {t.label} <span className="font-normal text-text-muted">({t.messages.length})</span>
                  </span>
                  <PastilleACocher n={t.nonLus} />
                  <span className="text-xs text-text-muted">{jour(t.dernier)}</span>
                  <span aria-hidden className="text-text-muted transition-transform group-open/type:rotate-180">▾</span>
                </summary>
                <div className="flex flex-col gap-2 border-t border-border p-2">
                  {t.messages.map((m) => (
                    <Message key={m.id} m={m} pending={pending} onAcknowledge={acknowledge} />
                  ))}
                </div>
              </details>
            ))}
          </div>
        </details>
      ))}

      {messages.some((m) => m.sender === "staff") && (
        <p className="border-t border-border pt-4 text-xs text-text-muted">
          Pour répondre, fais-le directement par email — cet espace sert uniquement à consulter tes
          messages et cocher « BIEN REÇU ».
        </p>
      )}
    </div>
  );
}
