"use client";

import { useEffect, useState } from "react";
import { AvatarPresence } from "@/components/equipe/avatar-presence";
import { releverPresence } from "@/lib/releve-client";
import type { PresenceMember } from "@/components/equipe/team-presence-list";

const POLL_INTERVAL_MS = 60_000;

// Juste les têtes, sans nom — pensé pour tenir dans le bandeau du header.
// N'affiche rien pour une assistante (pas d'"équipe" au sens de la page
// Équipe, réservée aux chef·fes) ni tant que le premier chargement n'a pas
// renvoyé de membres.
export function TeamPresenceStrip() {
  const [members, setMembers] = useState<PresenceMember[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    // Simple demande (src/app/api/releve), hors de la file des actions serveur. Pas de réponse (changement de page,
    // réseau coupé) : on garde l'affichage précédent, nouvel essai au tour suivant.
    async function load() {
      if (document.hidden) return; // onglet en arrière-plan : personne ne regarde
      const data = await releverPresence();
      if (!cancelled && data) setMembers(data);
    }
    load();
    const timer = setInterval(load, POLL_INTERVAL_MS);
    document.addEventListener("visibilitychange", load);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
    };
  }, []);

  if (!members || members.length === 0) return null;

  return (
    <div className="hidden items-center -space-x-2 md:flex">
      {members.map((m) => (
        <div key={m.id} className="rounded-full ring-2 ring-ink-raised" title={`${m.nom || m.email}${m.online ? " · connecté·e" : " · hors ligne"}`}>
          <AvatarPresence avatarUrl={m.avatarUrl} nom={m.nom} email={m.email} online={m.online} size={28} variant="dot-always" />
        </div>
      ))}
    </div>
  );
}
