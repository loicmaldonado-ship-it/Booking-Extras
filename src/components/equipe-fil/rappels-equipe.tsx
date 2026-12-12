"use client";

import { useState } from "react";
import Link from "@/components/ui/lien";
import { cn } from "@/lib/cn";
import { SelectMenu } from "@/components/ui/menu-choix";
import { AvatarPresence } from "@/components/equipe/avatar-presence";
import { cocherRappel, creerRappel, supprimerRappel } from "@/lib/equipe-fil/actions";
import { quandCourt } from "@/lib/equipe-fil/activite";
import {
  RAPPEL_MAX,
  aujourdhuiParis,
  echeanceTexte,
  filtrerRappels,
  nomDePage,
  nomDePageComplet,
  type FiltreRappels,
  type MembreEquipe,
  type RappelEquipe,
} from "@/lib/equipe-fil/rappels";

// Onglet « Rappels » de la fenêtre d'équipe (11/12/2026, demande de Loïc : « un système de rappel comme Rappels
// d'Apple. On ajoute des requêtes selon les pages et assigné à quelqu'un »). Une demande s'écrit depuis la page
// concernée — elle garde un bouton pour y revenir —, se confie à une personne du fil, et se coche une fois faite.
const PASTILLE = "rounded-full border-2 px-3 py-1 text-xs font-semibold";
const ACTIF = "border-text bg-coral text-ink";
const REPOS = "border-border-strong bg-ink text-text hover:border-text";
const PETIT = "rounded-full border-2 border-border-strong bg-ink px-3 py-0.5 text-xs font-semibold text-text hover:border-text";
// Dans le menu du site, une option sans valeur sert de titre non cliquable : « Toute l'équipe » porte une vraie valeur.
const TOUTE_EQUIPE = "equipe";
const CHAMP = "rounded-lg border-2 border-border-strong bg-ink px-2 py-1.5 text-sm text-text";

export function RappelsEquipe({
  cle,
  nomDuFil,
  pathname,
  moi,
  rappels,
  membres,
  recharger,
}: {
  cle: string;
  nomDuFil: string;
  pathname: string;
  moi: string | null;
  rappels: RappelEquipe[];
  membres: MembreEquipe[];
  recharger: () => Promise<void>;
}) {
  const [filtreChoisi, setFiltreChoisi] = useState<FiltreRappels | null>(null);
  const [ajout, setAjout] = useState(false);
  const [texte, setTexte] = useState("");
  const [pour, setPour] = useState(TOUTE_EQUIPE);
  const [echeance, setEcheance] = useState("");
  const [rattacher, setRattacher] = useState(true);
  const [occupe, setOccupe] = useState<string | null>(null);
  const [aSupprimer, setASupprimer] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const ou = { cle, pathname };
  const parFiltre: Record<FiltreRappels, RappelEquipe[]> = {
    moi: filtrerRappels(rappels, "moi", ou),
    page: filtrerRappels(rappels, "page", ou),
    fil: filtrerRappels(rappels, "fil", ou),
    faits: filtrerRappels(rappels, "faits", ou),
  };
  // Au départ : mes demandes s'il y en a, sinon celles du fil.
  const filtre: FiltreRappels = filtreChoisi ?? (parFiltre.moi.length > 0 ? "moi" : "fil");
  const visibles = parFiltre[filtre];
  const aujourdhui = aujourdhuiParis();
  const section = nomDePage(pathname);

  async function agir(id: string, action: () => Promise<{ error?: string }>, secours: string) {
    if (occupe) return;
    setOccupe(id);
    setErreur(null);
    try {
      const res = await action();
      if (res.error) setErreur(res.error);
      else await recharger();
    } catch {
      setErreur(secours);
    } finally {
      setOccupe(null);
    }
  }

  async function ajouter() {
    const propre = texte.trim();
    if (!propre) return;
    const titre = document.querySelector("main h1")?.textContent ?? null;
    await agir(
      "nouveau",
      async () => {
        const res = await creerRappel(cle, {
          texte: propre,
          pour: pour === TOUTE_EQUIPE ? null : pour,
          echeance: echeance || null,
          pageLien: rattacher ? `${pathname}${window.location.search}` : null,
          pageNom: rattacher ? nomDePageComplet(pathname, titre) : null,
        });
        if (!res.error) {
          setTexte("");
          setEcheance("");
          setAjout(false);
          // La nouvelle demande est visible tout de suite : dans « Pour moi » si elle m'est confiée, sinon dans le fil.
          setFiltreChoisi(pour === moi ? "moi" : "fil");
        }
        return res;
      },
      "Demande non enregistrée (connexion coupée ?). Réessaie."
    );
  }

  const LIBELLES: Record<FiltreRappels, string> = { moi: "Pour moi", page: "Cette page", fil: "Ce fil", faits: "Faits" };
  const VIDES: Record<FiltreRappels, string> = {
    moi: "Aucune demande à faire pour toi.",
    page: `Aucune demande à faire écrite depuis cette page (${section}).`,
    fil: `Aucune demande à faire dans « ${nomDuFil} ».`,
    faits: `Rien de coché depuis 30 jours dans « ${nomDuFil} ».`,
  };

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <div className="flex flex-wrap gap-1.5 border-b border-border-strong p-3" aria-label="Quelles demandes afficher">
        {(["moi", "page", "fil", "faits"] as const).map((f) => (
          <button key={f} type="button" aria-pressed={filtre === f} onClick={() => setFiltreChoisi(f)} className={cn(PASTILLE, filtre === f ? ACTIF : REPOS)}>
            {LIBELLES[f]}
            {f !== "faits" ? ` (${parFiltre[f].length})` : ""}
          </button>
        ))}
      </div>
      {erreur && <p role="alert" className="px-3 pt-2 text-sm font-semibold text-text">⚠️ {erreur}</p>}
      <ul className="flex flex-1 flex-col overflow-y-auto">
        {visibles.length === 0 ? (
          <li className="m-auto p-4 text-center text-sm text-text-muted">{VIDES[filtre]}</li>
        ) : (
          visibles.map((r) => {
            const quand = !r.fait && r.echeance ? echeanceTexte(r.echeance, aujourdhui) : null;
            return (
              <li key={r.id} className="flex gap-2.5 border-b border-border px-3 py-2.5">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={r.fait}
                  aria-label={r.fait ? `Rouvrir la demande : ${r.texte}` : `Marquer comme fait : ${r.texte}`}
                  title={r.fait ? "Rouvrir cette demande" : "Marquer comme fait"}
                  disabled={occupe === r.id}
                  onClick={() => agir(r.id, () => cocherRappel(r.id, !r.fait), "Changement non enregistré (connexion coupée ?). Réessaie.")}
                  className={cn(
                    "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-text text-sm font-bold disabled:opacity-50",
                    r.fait ? "bg-text text-ink" : "bg-ink text-text hover:bg-ink-raised-2"
                  )}
                >
                  {r.fait ? "✓" : ""}
                </button>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className={cn("whitespace-pre-wrap break-words text-sm text-text", r.fait && "line-through")}>{r.texte}</span>
                  {/* Les petites têtes : la personne à qui c'est confié, puis celle qui demande. */}
                  <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-text-muted">
                    <span className="flex items-center gap-1.5">
                      {r.pour && <AvatarPresence avatarUrl={r.pourPhoto} nom={r.pour} email={null} online={false} size={22} />}
                      <strong className="font-semibold text-text">{r.pourMoi ? "Pour toi" : r.pour ? `Pour ${r.pour}` : "Pour toute l'équipe"}</strong>
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span>· demandé par</span>
                      <AvatarPresence avatarUrl={r.dePhoto} nom={r.de} email={null} online={false} size={22} />
                      <span>{r.deMoi ? "toi" : r.de}</span>
                    </span>
                    <span>
                      · {quandCourt(r.le)}
                      {filtre === "moi" || filtre === "page" ? ` · ${r.fil}` : ""}
                    </span>
                  </span>
                  {r.fait ? (
                    <span className="text-xs font-semibold text-text">
                      ✓ Fait{r.faitPar ? ` par ${r.faitPar}` : ""}
                      {r.faitLe ? ` · ${quandCourt(r.faitLe)}` : ""}
                    </span>
                  ) : quand ? (
                    <span className="text-xs font-semibold text-text">
                      {quand.enRetard ? "⚠️ " : "📅 "}
                      {quand.texte}
                    </span>
                  ) : null}
                  {(r.pageLien || r.supprimable) && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {r.pageLien && (
                        <Link href={r.pageLien} className={PETIT}>
                          📍 {r.pageNom ?? "Voir la page"} →
                        </Link>
                      )}
                      {r.supprimable &&
                        (aSupprimer === r.id ? (
                          <>
                            <button
                              type="button"
                              disabled={occupe === r.id}
                              onClick={() => agir(r.id, () => supprimerRappel(r.id), "Suppression non enregistrée (connexion coupée ?). Réessaie.")}
                              className="rounded-full border-2 border-text bg-text px-3 py-0.5 text-xs font-semibold text-ink disabled:opacity-50"
                            >
                              Oui, supprimer
                            </button>
                            <button type="button" onClick={() => setASupprimer(null)} className={PETIT}>
                              Annuler
                            </button>
                          </>
                        ) : (
                          <button type="button" onClick={() => setASupprimer(r.id)} className={PETIT}>
                            Supprimer
                          </button>
                        ))}
                    </div>
                  )}
                </div>
              </li>
            );
          })
        )}
      </ul>
      {ajout ? (
        <form
          className="flex flex-col gap-2 border-t-2 border-border-strong p-3"
          onSubmit={(e) => {
            e.preventDefault();
            ajouter();
          }}
        >
          <textarea
            value={texte}
            onChange={(e) => setTexte(e.target.value)}
            rows={2}
            maxLength={RAPPEL_MAX}
            autoFocus
            aria-label={`Nouvelle demande dans « ${nomDuFil} »`}
            placeholder="Que faut-il faire ?"
            className="resize-none rounded-xl border-2 border-border-strong bg-ink px-3 py-2 text-sm text-text"
          />
          <div className="flex flex-wrap gap-2">
            <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs font-semibold">
              Pour
              <SelectMenu value={pour} onChange={(e) => setPour(e.target.value)} majuscules={false} aria-label="Pour qui" className={cn(CHAMP, "min-w-0 font-semibold")}>
                <option value={TOUTE_EQUIPE}>Toute l&apos;équipe</option>
                {membres.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id === moi ? `Moi (${m.nom})` : m.nom}
                  </option>
                ))}
              </SelectMenu>
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold">
              Pour le (facultatif)
              <input type="date" value={echeance} min={aujourdhui} onChange={(e) => setEcheance(e.target.value)} className={CHAMP} />
            </label>
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold">
            <input type="checkbox" checked={rattacher} onChange={(e) => setRattacher(e.target.checked)} className="h-4 w-4" />
            <span>📍 Garder un bouton vers cette page ({section})</span>
          </label>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={occupe === "nouveau" || !texte.trim()}
              className="flex-1 rounded-full border-2 border-text bg-text px-4 py-2 text-sm font-semibold text-ink disabled:opacity-50"
            >
              {occupe === "nouveau" ? "Ajout…" : `Ajouter dans « ${nomDuFil} »`}
            </button>
            <button type="button" onClick={() => setAjout(false)} className="rounded-full border-2 border-border-strong bg-ink px-4 py-2 text-sm font-semibold text-text hover:border-text">
              Annuler
            </button>
          </div>
        </form>
      ) : (
        <div className="border-t-2 border-border-strong p-3">
          <button
            type="button"
            onClick={() => {
              setAjout(true);
              setErreur(null);
            }}
            className="w-full rounded-full border-2 border-text bg-text px-4 py-2 text-sm font-semibold text-ink"
          >
            ＋ Nouvelle demande
          </button>
        </div>
      )}
    </div>
  );
}
