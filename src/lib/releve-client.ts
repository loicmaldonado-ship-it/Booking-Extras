import type { PanneauRange } from "@/lib/notifications/rangement";
import type { EtatEquipe, FilLuEquipe, LigneActivite, SectionActivite } from "@/lib/equipe-fil/activite";
import type { MembreEquipe, RappelEquipe } from "@/lib/equipe-fil/rappels";
import type { PresenceMember } from "@/components/equipe/team-presence-list";

// Relevés automatiques de la page, côté navigateur (voir src/app/api/releve/route.ts) : de simples demandes, qui ne
// passent pas par la file des actions serveur. null = pas de réponse exploitable (réseau coupé, session expirée —
// la redirection vers /login n'est pas suivie) : on garde l'affichage en place et on réessaie au tour suivant.
async function lire<T>(init: RequestInit & { adresse: string }): Promise<T | null> {
  try {
    const { adresse, ...reste } = init;
    const reponse = await fetch(adresse, { cache: "no-store", credentials: "same-origin", redirect: "manual", ...reste });
    if (!reponse.ok) return null;
    return (await reponse.json()) as T;
  } catch {
    return null;
  }
}

export const releverCloche = () => lire<{ rangement: PanneauRange; unreadCount: number }>({ adresse: "/api/releve?quoi=cloche" });

export const releverPresence = () => lire<PresenceMember[]>({ adresse: "/api/releve?quoi=presence" });

export const releverActiviteNouvelle = (projetId: string, section: SectionActivite) =>
  lire<{ nouveau: boolean }>({ adresse: `/api/releve?quoi=activite&projet=${encodeURIComponent(projetId)}&section=${section}` });

// Fenêtre volante « 🕘 Activité » : ses lignes. En POST, parce que cette lecture marque l'activité comme vue.
export const releverActivite = (projetId: string, section: SectionActivite) =>
  lire<{ error?: string; lignes: LigneActivite[] }>({
    adresse: "/api/releve",
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ quoi: "activite", projetId, section }),
  });

// « ✅ Pointage » d'une journée (fin de l'onglet Documents) : l'heure d'arrivée par booking, relue toutes les 20 secondes.
export const releverPointage = (projetId: string, date: string) =>
  lire<{ error?: string; arrivees: Record<string, string> }>({
    adresse: `/api/releve?quoi=pointage&projet=${encodeURIComponent(projetId)}&date=${encodeURIComponent(date)}`,
  });

export type FilLu = FilLuEquipe;
export type RappelsLus = { error?: string; rappels: RappelEquipe[]; membres: MembreEquipe[] };

export const releverEquipe = (ouverte: { lire: "chat" | "rappels"; cle: string } | null) =>
  lire<{ lu: FilLu | RappelsLus | null; etat: EtatEquipe | null }>({
    adresse: "/api/releve",
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(ouverte ?? {}),
  });

export const releverMails = (projetId: string) =>
  lire<{ nouvelles: number; releveLe: string | null; erreur?: string }>({
    adresse: "/api/releve",
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ quoi: "mails", projetId }),
  });

// « 📱 Relever les textos » : où en est la demande faite au relais Mac.
export const releverTextos = () =>
  lire<{ enCours: boolean; nouvelles: number; erreur: string | null }>({ adresse: "/api/releve?quoi=textos" });

// Chat d'équipe : signale que la personne écrit dans ce fil, et pose ou retire une réaction sur un message.
const posterEquipe = <T>(corps: Record<string, string>) =>
  lire<T>({ adresse: "/api/releve", method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) });

export const signalerSaisie = (cle: string) => posterEquipe<{ ok: boolean }>({ quoi: "saisie", cle });

export const reagir = (id: string, emoji: string) => posterEquipe<{ error?: string }>({ quoi: "reaction", id, emoji });
