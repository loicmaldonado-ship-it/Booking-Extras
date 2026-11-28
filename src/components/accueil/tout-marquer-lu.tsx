"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCheck } from "lucide-react";
import { markAllNotificationsLues } from "@/lib/notifications/actions";

// Marque toutes les nouveautés de l'équipe comme lues (même effet que dans la cloche).
export function ToutMarquerLu() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);

  function marquer() {
    setErreur(null);
    startTransition(async () => {
      const res = await markAllNotificationsLues();
      if (res.error) setErreur(res.error);
      else router.refresh();
    });
  }

  return (
    <div className="flex items-center gap-2">
      {erreur && <span className="text-xs text-danger">{erreur}</span>}
      <button
        type="button"
        onClick={marquer}
        disabled={pending}
        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-border-strong bg-ink px-3 py-1 text-xs font-semibold text-text transition-colors hover:border-coral hover:text-coral disabled:opacity-50"
      >
        <CheckCheck size={14} />
        {pending ? "Un instant…" : "Tout marquer comme lu"}
      </button>
    </div>
  );
}
