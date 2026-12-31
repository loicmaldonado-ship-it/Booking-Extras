"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { SelectMenu } from "@/components/ui/menu-choix";
import { envoyerMessageEquipe, etatEquipe, lireRappels } from "@/lib/equipe-fil/actions";
import { lancerBouquet } from "@/components/ui/effets";
import { reagir as posterReaction, releverEquipe } from "@/lib/releve-client";
import { jouerSonNotif, RELEVE_CACHE_MS, releveUtile } from "@/lib/son-notifs";
import { deposerPiece, type PieceAEnvoyer } from "@/lib/equipe-fil/envoi-piece";
import {
  FIL_GENERAL,
  apercuMessage,
  basculerReactionLocale,
  signatureFil,
  type EtatEquipe,
  type FilLuEquipe,
  type GenrePiece,
  type MessageEquipe,
  type VuPar,
} from "@/lib/equipe-fil/activite";
import type { MembreEquipe, RappelEquipe } from "@/lib/equipe-fil/rappels";
import { ouvertureEquipe } from "@/lib/push/equipe-regles";
import { ListeMessages, SaisieMessage } from "./discussion-equipe";
import { RappelsEquipe } from "./rappels-equipe";

// Fenêtre d'équipe (11/12/2026, demande de Loïc) : « une petite fenêtre volante en bas à droite, qui se déplie quand
// il y a un message ». Repliée : un bouton qui dit en toutes lettres ce qu'il y a de nouveau. Dépliée : la discussion
// de l'équipe (fil « Général » ou fil d'un projet) et les rappels (demandes confiées à quelqu'un, voir
// rappels-equipe.tsx). Le tableau d'activité, lui, s'ouvre depuis le bandeau de titre des pages (bouton-activite.tsx).
const RELEVE_REPLIEE_MS = 20_000;
// Discussion ouverte : relevée toutes les 3 secondes (5 avant le 13/12/2026), pour que la bulle « en train d'écrire »
// et les réactions des autres arrivent vite.
const RELEVE_DISCUSSION_MS = 3_000;

// Message affiché tout de suite à l'envoi, en attendant la réponse du serveur. `avant` : les messages déjà là au moment
// de l'envoi, pour reconnaître le sien quand un relevé le rapporte avant la fin de l'envoi (jamais affiché deux fois).
type EnAttente = { id: string; texte: string; genre: GenrePiece | null; le: string; avant: Set<string> };

type Onglet = "chat" | "rappels";

const ONGLET = "flex-1 whitespace-nowrap rounded-full border-2 px-3 py-1.5 text-sm font-semibold transition-colors";
const ACTIF = "border-text bg-coral text-ink";
const REPOS = "border-border-strong bg-ink text-text hover:border-text";

export function FenetreEquipe() {
  const pathname = usePathname() ?? "";
  const [ouverte, setOuverte] = useState(false);
  const [onglet, setOnglet] = useState<Onglet>("chat");
  // Fil choisi à la main ; sinon celui du projet en cours, sinon « Général ».
  const [choix, setChoix] = useState<string | null>(null);
  const [etat, setEtat] = useState<EtatEquipe | null>(null);
  const [messages, setMessages] = useState<MessageEquipe[]>([]);
  const [rappels, setRappels] = useState<RappelEquipe[]>([]);
  const [membres, setMembres] = useState<MembreEquipe[]>([]);
  const [ecrivent, setEcrivent] = useState<string[]>([]);
  const [vuPar, setVuPar] = useState<VuPar | null>(null);
  const [enAttente, setEnAttente] = useState<EnAttente[]>([]);
  const [erreur, setErreur] = useState<string | null>(null);
  // Arrivée depuis une notification du téléphone (/notifs → « /?equipe=<fil> ») : la fenêtre s'ouvre sur ce fil, ou sur
  // les rappels ; l'adresse est nettoyée. Un fil non permis est refusé par le serveur, comme toujours.
  useEffect(() => {
    const url = new URL(window.location.href);
    const cible = ouvertureEquipe(url.searchParams.get("equipe"));
    if (!cible) return;
    const depart = setTimeout(() => {
      url.searchParams.delete("equipe");
      window.history.replaceState(window.history.state, "", url);
      if (cible !== "rappels") setChoix(cible);
      setOnglet(cible === "rappels" ? "rappels" : "chat");
      setOuverte(true);
    }, 0);
    return () => clearTimeout(depart);
  }, [pathname]);
  // La relève en cours d'usage, pour la relancer tout de suite après une réaction.
  const releverMaintenant = useRef<() => void>(() => {});

  // Ce qu'un fil lu rapporte. Même contenu qu'à l'écran : on ne touche à rien, la liste ne se redessine pas.
  const afficherFil = useCallback((fil: FilLuEquipe) => {
    setMessages((avant) => (signatureFil(avant) === signatureFil(fil.messages) ? avant : fil.messages));
    setEcrivent((avant) => (avant.join("|") === fil.ecrivent.join("|") ? avant : fil.ecrivent));
    const vu = fil.vuPar ?? null;
    setVuPar((avant) => (avant?.id === vu?.id && avant?.noms.join("|") === vu?.noms.join("|") ? avant : vu));
  }, []);

  const cle = choix ?? etat?.projetCourant ?? FIL_GENERAL;

  // Dernières valeurs, lues par la relève périodique sans la relancer à chaque frappe.
  const derniers = useRef({ cle, ouverte, onglet, annonce: null as string | null, rappelAnnonce: null as string | null });
  useEffect(() => {
    derniers.current = { ...derniers.current, cle, ouverte, onglet };
  });

  const dernierReleveCache = useRef(0);
  const filSuivi = ouverte ? cle : null;
  useEffect(() => {
    let arrete = false;
    async function relever() {
      // Onglet caché du navigateur : pas de relève, sauf si le son est activé — alors une par minute au plus, pour
      // sonner à l'arrivée d'un message ou d'un rappel (13/12/2026), et sans rien marquer comme lu.
      const cache = document.hidden;
      if (cache) {
        if (!releveUtile() || Date.now() - dernierReleveCache.current < RELEVE_CACHE_MS - 5_000) return;
        dernierReleveCache.current = Date.now();
      }
      const vu = derniers.current;
      try {
        // Fenêtre dépliée : ce qu'elle montre est relu (et donc marqué comme vu) avant de compter les nouveautés.
        // Une seule demande pour les deux (src/app/api/releve), hors de la file des actions serveur : un clic qui
        // enregistre n'attend plus la fin du relevé (vitesse, 12/12/2026).
        const releve = await releverEquipe(vu.ouverte && !cache ? { lire: vu.onglet, cle: vu.cle } : null);
        if (arrete || !releve) return;
        const res = releve.lu;
        if (res) {
          if (res.error) setErreur(res.error);
          else if ("messages" in res) afficherFil(res);
          else {
            setRappels(res.rappels);
            setMembres(res.membres);
          }
        }
        const e = releve.etat;
        if (!e) return;
        setEtat(e);
        // Un message de quelqu'un d'autre vient d'arriver : la fenêtre repliée se déplie sur son fil, une seule fois par
        // message. Déjà dépliée, elle ne change pas de fil sous les doigts : le compteur du fil suffit.
        if (e.dernier && e.dernier.id !== derniers.current.annonce) {
          derniers.current.annonce = e.dernier.id;
          jouerSonNotif({ sorte: "equipe" }); // son de l'équipe, différent de celui de la cloche (même réglage, dans son panneau)
          if (!vu.ouverte) {
            setChoix(e.dernier.cle);
            setOnglet("chat");
            setOuverte(true);
            return;
          }
        }
        // Même chose quand quelqu'un vient de lui confier une demande : la fenêtre repliée se déplie sur ses rappels.
        if (e.rappelNouveau && e.rappelNouveau.id !== derniers.current.rappelAnnonce) {
          derniers.current.rappelAnnonce = e.rappelNouveau.id;
          jouerSonNotif({ sorte: "equipe" });
          if (!vu.ouverte) {
            setChoix(e.rappelNouveau.cle);
            setOnglet("rappels");
            setOuverte(true);
          }
        }
      } catch {
        // Appel interrompu (page quittée, réseau coupé) : nouvel essai au tour suivant.
      }
    }
    releverMaintenant.current = relever;
    const depart = setTimeout(relever, 0);
    const tour = setInterval(relever, ouverte && onglet === "chat" ? RELEVE_DISCUSSION_MS : RELEVE_REPLIEE_MS);
    const auRetour = () => {
      if (!document.hidden) relever();
    };
    document.addEventListener("visibilitychange", auRetour);
    return () => {
      arrete = true;
      clearTimeout(depart);
      clearInterval(tour);
      document.removeEventListener("visibilitychange", auRetour);
    };
    // Fenêtre repliée : le fil affiché ne compte pas (seuls les compteurs sont relevés). Sans cela, la relève partait
    // deux fois à chaque ouverture de page — une fois au départ, une fois quand le fil du projet en cours était connu.
  }, [ouverte, onglet, filSuivi, afficherFil]);

  // Fil changé : les « en train d'écrire » de l'ancien fil ne valent plus.
  const [filAffiche, setFilAffiche] = useState(cle);
  if (filAffiche !== cle) {
    setFilAffiche(cle);
    setEcrivent([]);
    setVuPar(null);
  }

  // Derniers messages reçus, lus par l'envoi sans le recréer à chaque relevé.
  const derniersMessages = useRef<MessageEquipe[]>([]);
  useEffect(() => {
    derniersMessages.current = messages;
  });

  // Envoi : le message s'affiche tout de suite (« envoi… »), la zone de saisie est déjà libre ; le fil à jour revient
  // dans la même réponse. En cas d'échec, le message est retiré et son texte rendu à la zone de saisie.
  const envoyer = useCallback(
    async (texte: string, piece?: PieceAEnvoyer): Promise<boolean> => {
      const provisoire: EnAttente = {
        id: `attente-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        texte,
        genre: piece?.genre ?? null,
        le: new Date().toISOString(),
        avant: new Set(derniersMessages.current.map((m) => m.id)),
      };
      const filEnvoi = derniers.current.cle;
      setErreur(null);
      setEnAttente((liste) => [...liste, provisoire]);
      try {
        // Vocal ou image : le fichier part d'abord dans l'espace de stockage, puis le message le désigne.
        const depot = piece ? await deposerPiece(filEnvoi, piece) : null;
        if (depot && "error" in depot) {
          setErreur(depot.error);
          return false;
        }
        const res = await envoyerMessageEquipe(filEnvoi, texte, depot ? { chemin: depot.chemin, genre: depot.genre, duree: piece?.duree } : undefined);
        if (res.error) {
          setErreur(res.error);
          return false;
        }
        if (res.fil && derniers.current.cle === filEnvoi) afficherFil(res.fil);
        return true;
      } catch {
        setErreur("Message non envoyé (connexion coupée ?). Réessaie.");
        return false;
      } finally {
        setEnAttente((liste) => liste.filter((m) => m.id !== provisoire.id));
      }
    },
    [afficherFil]
  );

  // Réaction : posée ou retirée tout de suite à l'écran, puis confirmée par une relève.
  const reagir = useCallback((id: string, emoji: string) => {
    setErreur(null);
    // Réaction posée (pas retirée : sa pastille n'est pas encore la mienne) : elle jaillit en petit bouquet.
    const pastille = document.querySelector(`[data-reaction="${CSS.escape(`${id}:${emoji}`)}"]`);
    if (pastille?.getAttribute("aria-pressed") !== "true") lancerBouquet(`${id}:${emoji}`, emoji);
    setMessages((avant) => basculerReactionLocale(avant, id, emoji));
    void posterReaction(id, emoji).then((res) => {
      if (!res || res.error) setErreur(res?.error ?? "Réaction non enregistrée (connexion coupée ?). Réessaie.");
      releverMaintenant.current();
    });
  }, []);

  // Messages affichés : ceux du serveur, puis mes envois en cours que le serveur n'a pas encore rapportés.
  const affiches = useMemo(() => {
    const restants = enAttente.filter(
      (p) => !messages.some((m) => m.deMoi && m.texte === p.texte && (m.piece?.genre ?? null) === p.genre && !p.avant.has(m.id))
    );
    if (restants.length === 0) return messages;
    const mien = [...messages].reverse().find((m) => m.deMoi);
    return [
      ...messages,
      ...restants.map<MessageEquipe>((p) => ({
        id: p.id,
        auteurId: mien?.auteurId ?? null,
        auteur: mien?.auteur ?? "Toi",
        photo: mien?.photo ?? null,
        // Vocal ou image en cours d'envoi : une ligne le dit (« 🎤 Message vocal »), le lecteur arrive avec le message.
        texte: apercuMessage(p.texte, p.genre),
        le: p.le,
        deMoi: true,
        reactions: [],
        piece: null,
        enAttente: true,
      })),
    ];
  }, [messages, enAttente]);

  // Après une demande ajoutée, cochée ou supprimée : la liste et les compteurs sont relus tout de suite.
  async function rechargerRappels() {
    const res = await lireRappels(cle);
    if (!res.error) {
      setRappels(res.rappels);
      setMembres(res.membres);
    }
    const e = await etatEquipe();
    if (e) setEtat(e);
  }

  const fils = etat?.fils ?? [{ cle: FIL_GENERAL, nom: "Général", nonLus: 0 }];
  const nonLus = fils.reduce((n, f) => n + f.nonLus, 0);
  const nomDuFil = fils.find((f) => f.cle === cle)?.nom ?? "Général";
  const aFaire = etat?.rappelsPourMoi ?? 0;
  const pluriel = (n: number) => (n > 1 ? "s" : "");
  const resume = [
    nonLus > 0 ? `${nonLus} message${pluriel(nonLus)} non lu${pluriel(nonLus)}` : null,
    aFaire > 0 ? `${aFaire} rappel${pluriel(aFaire)} pour toi` : null,
  ].filter(Boolean);

  if (!ouverte) {
    return (
      <button
        type="button"
        onClick={() => setOuverte(true)}
        aria-label={`Ouvrir la fenêtre d'équipe${resume.length > 0 ? ` : ${resume.join(", ")}` : ""}`}
        className={cn(
          "bouton-equipe print:hidden fixed bottom-4 right-4 z-30 flex items-center gap-2 rounded-full border-2 border-text px-4 py-2.5 text-sm font-semibold shadow-lg transition-colors max-sm:bottom-3 max-sm:right-3 max-sm:px-3",
          nonLus > 0 ? "bg-coral text-ink" : "bg-text text-ink hover:bg-text/85"
        )}
      >
        <span aria-hidden>💬</span>
        {/* Téléphone : l'icône seule, pour ne plus recouvrir les boutons du bas des cartes (le nom reste lu à voix haute). */}
        <span className="max-sm:sr-only">Équipe</span>
        {nonLus > 0 && (
          <span className="rounded-full bg-ink px-2 py-0.5 text-xs font-bold text-text">
            {nonLus} non lu{pluriel(nonLus)}
          </span>
        )}
        {aFaire > 0 && (
          <span className="rounded-full bg-ink px-2 py-0.5 text-xs font-bold text-text">
            {aFaire} rappel{pluriel(aFaire)} pour toi
          </span>
        )}
      </button>
    );
  }

  return (
    <section
      aria-label="Fenêtre d'équipe"
      className="fenetre-equipe fenetre-entree print:hidden fixed bottom-4 right-3 z-50 flex h-[min(34rem,calc(100dvh-6rem))] w-[min(26rem,calc(100vw-1.5rem))] flex-col rounded-2xl border-2 border-border-strong bg-ink shadow-xl sm:right-4"
    >
      <header className="flex flex-col gap-2 rounded-t-2xl border-b-2 border-border-strong bg-ink-raised p-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold">💬 Équipe</h2>
          <button
            type="button"
            onClick={() => setOuverte(false)}
            className="rounded-full border-2 border-border-strong bg-ink px-3 py-1 text-sm font-semibold text-text hover:border-text"
          >
            ▾ Replier
          </button>
        </div>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <span className="shrink-0">Fil</span>
          <SelectMenu
            aria-label="Fil affiché"
            value={cle}
            onChange={(e) => {
              setChoix(e.target.value);
              setErreur(null);
            }}
            className="min-w-0 flex-1 rounded-lg border-2 border-border-strong bg-ink px-2 py-1.5 text-sm font-semibold text-text"
          >
            {fils.map((f) => (
              <option key={f.cle} value={f.cle}>
                {f.cle === FIL_GENERAL ? "Général (toute l'équipe)" : f.nom}
                {f.nonLus > 0 ? ` — ${f.nonLus} non lu${f.nonLus > 1 ? "s" : ""}` : ""}
              </option>
            ))}
          </SelectMenu>
        </label>
        <div className="flex gap-1.5" role="tablist" aria-label="Contenu de la fenêtre">
          <button type="button" role="tab" aria-selected={onglet === "chat"} onClick={() => setOnglet("chat")} className={cn(ONGLET, onglet === "chat" ? ACTIF : REPOS)}>
            💬 Discussion{nonLus > 0 ? ` (${nonLus})` : ""}
          </button>
          <button type="button" role="tab" aria-selected={onglet === "rappels"} onClick={() => setOnglet("rappels")} className={cn(ONGLET, onglet === "rappels" ? ACTIF : REPOS)}>
            ✅ Rappels{aFaire > 0 ? ` (${aFaire})` : ""}
          </button>
        </div>
      </header>

      {onglet === "chat" ? (
        <>
          <ListeMessages messages={affiches} ecrivent={ecrivent} vuPar={vuPar} nomDuFil={nomDuFil} reagir={reagir} />
          <SaisieMessage cle={cle} nomDuFil={nomDuFil} erreur={erreur} envoyer={envoyer} />
        </>
      ) : (
        <RappelsEquipe cle={cle} nomDuFil={nomDuFil} pathname={pathname} moi={etat?.moi ?? null} rappels={rappels} membres={membres} recharger={rechargerRappels} />
      )}
    </section>
  );
}
