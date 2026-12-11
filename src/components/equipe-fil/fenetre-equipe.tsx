"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { SelectMenu } from "@/components/ui/menu-choix";
import { envoyerMessageEquipe, etatEquipe, lireActivite, lireFil, lireRappels } from "@/lib/equipe-fil/actions";
import {
  FIL_GENERAL,
  TEXTE_MAX,
  quandCourt,
  type EtatEquipe,
  type LigneActivite,
  type MessageEquipe,
  type SectionActivite,
} from "@/lib/equipe-fil/activite";
import type { MembreEquipe, RappelEquipe } from "@/lib/equipe-fil/rappels";
import { RappelsEquipe } from "./rappels-equipe";

// Fenêtre d'équipe (11/12/2026, demande de Loïc) : « une petite fenêtre volante en bas à droite, qui se déplie quand
// il y a un message ». Repliée : un bouton qui dit en toutes lettres ce qu'il y a de nouveau. Dépliée : la discussion
// de l'équipe (fil « Général » ou fil d'un projet), le tableau d'activité du Casting et du Booking, et les rappels
// (demandes confiées à quelqu'un, voir rappels-equipe.tsx).
const RELEVE_REPLIEE_MS = 20_000;
const RELEVE_DISCUSSION_MS = 5_000;

type Onglet = "chat" | "activite" | "rappels";
type Filtre = "tout" | SectionActivite;

const ONGLET = "flex-1 whitespace-nowrap rounded-full border-2 px-1.5 py-1.5 text-[13px] font-semibold transition-colors";
const ACTIF = "border-text bg-coral text-ink";
const REPOS = "border-border-strong bg-ink text-text hover:border-text";
const SECTIONS: Record<SectionActivite, string> = { casting: "Casting", booking: "Booking" };

export function FenetreEquipe() {
  const pathname = usePathname() ?? "";
  const [ouverte, setOuverte] = useState(false);
  const [onglet, setOnglet] = useState<Onglet>("chat");
  // Fil choisi à la main ; sinon celui du projet en cours, sinon « Général ».
  const [choix, setChoix] = useState<string | null>(null);
  const [etat, setEtat] = useState<EtatEquipe | null>(null);
  const [messages, setMessages] = useState<MessageEquipe[]>([]);
  const [lignes, setLignes] = useState<LigneActivite[]>([]);
  const [rappels, setRappels] = useState<RappelEquipe[]>([]);
  const [membres, setMembres] = useState<MembreEquipe[]>([]);
  const [filtreChoisi, setFiltreChoisi] = useState<Filtre | null>(null);
  const [texte, setTexte] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const liste = useRef<HTMLDivElement>(null);

  const cle = choix ?? etat?.projetCourant ?? FIL_GENERAL;
  // Dans le Casting, l'activité du Casting d'abord ; dans Bookings, celle du Booking ; ailleurs, tout.
  const filtre: Filtre = filtreChoisi ?? (pathname.startsWith("/casting") ? "casting" : pathname.startsWith("/bookings") ? "booking" : "tout");

  // Dernières valeurs, lues par la relève périodique sans la relancer à chaque frappe.
  const derniers = useRef({ cle, ouverte, onglet, annonce: null as string | null, rappelAnnonce: null as string | null });
  useEffect(() => {
    derniers.current = { ...derniers.current, cle, ouverte, onglet };
  });

  useEffect(() => {
    let arrete = false;
    async function relever() {
      if (document.hidden) return;
      const vu = derniers.current;
      try {
        // Fenêtre dépliée : ce qu'elle montre est relu (et donc marqué comme vu) avant de compter les nouveautés.
        if (vu.ouverte) {
          const res = vu.onglet === "chat" ? await lireFil(vu.cle) : vu.onglet === "activite" ? await lireActivite(vu.cle) : await lireRappels(vu.cle);
          if (arrete) return;
          if (res.error) setErreur(res.error);
          else if ("messages" in res) setMessages(res.messages);
          else if ("lignes" in res) setLignes(res.lignes);
          else {
            setRappels(res.rappels);
            setMembres(res.membres);
          }
        }
        const e = await etatEquipe(vu.cle);
        if (arrete || !e) return;
        setEtat(e);
        // Un message de quelqu'un d'autre vient d'arriver : la fenêtre repliée se déplie sur son fil, une seule fois par
        // message. Déjà dépliée, elle ne change pas de fil sous les doigts : le compteur du fil suffit.
        if (e.dernier && e.dernier.id !== derniers.current.annonce) {
          derniers.current.annonce = e.dernier.id;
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
  }, [ouverte, onglet, cle]);

  // Discussion : toujours calée sur le dernier message.
  useEffect(() => {
    if (ouverte && onglet === "chat" && liste.current) liste.current.scrollTop = liste.current.scrollHeight;
  }, [messages, ouverte, onglet]);

  async function envoyer() {
    const propre = texte.trim();
    if (!propre || envoi) return;
    setEnvoi(true);
    setErreur(null);
    try {
      const res = await envoyerMessageEquipe(cle, propre);
      if (res.error) {
        setErreur(res.error);
        return;
      }
      setTexte("");
      const suite = await lireFil(cle);
      if (!suite.error) setMessages(suite.messages);
    } catch {
      setErreur("Message non envoyé (connexion coupée ?). Réessaie.");
    } finally {
      setEnvoi(false);
    }
  }

  // Après une demande ajoutée, cochée ou supprimée : la liste et les compteurs sont relus tout de suite.
  async function rechargerRappels() {
    const res = await lireRappels(cle);
    if (!res.error) {
      setRappels(res.rappels);
      setMembres(res.membres);
    }
    const e = await etatEquipe(cle);
    if (e) setEtat(e);
  }

  const fils = etat?.fils ?? [{ cle: FIL_GENERAL, nom: "Général", nonLus: 0 }];
  const nonLus = fils.reduce((n, f) => n + f.nonLus, 0);
  const nomDuFil = fils.find((f) => f.cle === cle)?.nom ?? "Général";
  const visibles = filtre === "tout" ? lignes : lignes.filter((l) => l.section === filtre);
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
          "bouton-equipe print:hidden fixed bottom-4 right-4 z-30 flex items-center gap-2 rounded-full border-2 border-text px-4 py-2.5 text-sm font-semibold shadow-lg transition-colors",
          nonLus > 0 ? "bg-coral text-ink" : "bg-text text-ink hover:bg-text/85"
        )}
      >
        <span aria-hidden>💬</span>
        <span>Équipe</span>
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
        {nonLus === 0 && aFaire === 0 && etat?.activiteNouvelle && (
          <span className="rounded-full bg-ink px-2 py-0.5 text-xs font-bold text-text">activité : du nouveau</span>
        )}
      </button>
    );
  }

  return (
    <section
      aria-label="Fenêtre d'équipe"
      className="fenetre-entree print:hidden fixed bottom-4 right-3 z-50 flex h-[min(34rem,calc(100dvh-6rem))] w-[min(26rem,calc(100vw-1.5rem))] flex-col rounded-2xl border-2 border-border-strong bg-ink shadow-xl sm:right-4"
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
          <button type="button" role="tab" aria-selected={onglet === "activite"} onClick={() => setOnglet("activite")} className={cn(ONGLET, onglet === "activite" ? ACTIF : REPOS)}>
            🕘 Activité{etat?.activiteNouvelle && onglet !== "activite" ? " · nouveau" : ""}
          </button>
          <button type="button" role="tab" aria-selected={onglet === "rappels"} onClick={() => setOnglet("rappels")} className={cn(ONGLET, onglet === "rappels" ? ACTIF : REPOS)}>
            ✅ Rappels{aFaire > 0 ? ` (${aFaire})` : ""}
          </button>
        </div>
      </header>

      {onglet === "chat" ? (
        <>
          <div ref={liste} className="flex flex-1 flex-col gap-3 overflow-y-auto p-3" aria-live="polite">
            {messages.length === 0 ? (
              <p className="m-auto text-center text-sm text-text-muted">
                Aucun message dans « {nomDuFil} ».<br />Écris le premier.
              </p>
            ) : (
              messages.map((m) => (
                <div key={m.id} className={cn("flex max-w-[88%] flex-col gap-0.5", m.deMoi ? "self-end items-end" : "self-start items-start")}>
                  <span className="text-xs font-semibold text-text">
                    {m.deMoi ? "Toi" : m.auteur} <span className="font-normal text-text-muted">· {quandCourt(m.le)}</span>
                  </span>
                  <p className={cn("whitespace-pre-wrap break-words rounded-2xl border-2 px-3 py-2 text-sm", m.deMoi ? "border-text bg-ink-raised-2" : "border-border-strong bg-ink-raised")}>
                    {m.texte}
                  </p>
                </div>
              ))
            )}
          </div>
          <form
            className="flex flex-col gap-2 border-t-2 border-border-strong p-3"
            onSubmit={(e) => {
              e.preventDefault();
              envoyer();
            }}
          >
            {erreur && <p role="alert" className="text-sm font-semibold text-text">⚠️ {erreur}</p>}
            <div className="flex items-end gap-2">
              <textarea
                value={texte}
                onChange={(e) => setTexte(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    envoyer();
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
                disabled={envoi || !texte.trim()}
                className="rounded-full border-2 border-text bg-text px-4 py-2 text-sm font-semibold text-ink disabled:opacity-50"
              >
                {envoi ? "Envoi…" : "Envoyer"}
              </button>
            </div>
          </form>
        </>
      ) : onglet === "activite" ? (
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="flex gap-2 border-b border-border-strong p-3" aria-label="Section">
            {(["tout", "casting", "booking"] as const).map((f) => (
              <button key={f} type="button" aria-pressed={filtre === f} onClick={() => setFiltreChoisi(f)} className={cn("rounded-full border-2 px-3 py-1 text-xs font-semibold", filtre === f ? ACTIF : REPOS)}>
                {f === "tout" ? "Tout" : SECTIONS[f]}
              </button>
            ))}
          </div>
          {erreur && <p role="alert" className="px-3 pt-2 text-sm font-semibold text-text">⚠️ {erreur}</p>}
          <ul className="flex flex-1 flex-col overflow-y-auto">
            {visibles.length === 0 ? (
              <li className="m-auto p-4 text-center text-sm text-text-muted">
                Rien sur les 30 derniers jours{filtre !== "tout" ? ` côté ${SECTIONS[filtre]}` : ""}.
              </li>
            ) : (
              visibles.map((l) => (
                <li key={l.id} className="flex flex-col gap-1 border-b border-border px-3 py-2.5 text-sm">
                  <span className="text-xs text-text-muted">
                    <strong className="font-semibold text-text">{quandCourt(l.le)}</strong> · {SECTIONS[l.section]}
                    {l.projet ? ` · ${l.projet}` : ""}
                  </span>
                  <span className="break-words text-text">{l.texte}</span>
                  {l.lien && (
                    <Link href={l.lien} className="self-start rounded-full border-2 border-border-strong bg-ink px-3 py-0.5 text-xs font-semibold text-text hover:border-text">
                      Voir →
                    </Link>
                  )}
                </li>
              ))
            )}
          </ul>
        </div>
      ) : (
        <RappelsEquipe cle={cle} nomDuFil={nomDuFil} pathname={pathname} moi={etat?.moi ?? null} rappels={rappels} membres={membres} recharger={rechargerRappels} />
      )}
    </section>
  );
}
