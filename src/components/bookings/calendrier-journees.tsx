"use client";

import { useState, useTransition } from "react";
import Link from "@/components/ui/lien";
import { useRouter } from "next/navigation";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { creerJournees } from "@/lib/bookings/actions";
import { ImportDepouillement } from "@/components/bookings/import-depouillement";
import { cn } from "@/lib/cn";

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const JOURS = ["L", "M", "M", "J", "V", "S", "D"];

// Dates en texte ISO (AAAA-MM-JJ) partout : jamais de fuseau horaire en jeu.
const iso = (a: number, m: number, j: number) => `${a}-${String(m + 1).padStart(2, "0")}-${String(j).padStart(2, "0")}`;
const joursDuMois = (a: number, m: number) => new Date(Date.UTC(a, m + 1, 0)).getUTCDate();
// 0 = lundi … 6 = dimanche
const premierJour = (a: number, m: number) => (new Date(Date.UTC(a, m, 1)).getUTCDay() + 6) % 7;

function jourDe(date: string) {
  return Number(date.slice(8, 10));
}

// Toutes les dates entre deux dates incluses.
function plage(a: string, b: string): string[] {
  const [d1, d2] = a <= b ? [a, b] : [b, a];
  const res: string[] = [];
  for (let t = new Date(`${d1}T00:00:00.000Z`).getTime(); t <= new Date(`${d2}T00:00:00.000Z`).getTime(); t += 86_400_000) {
    res.push(new Date(t).toISOString().slice(0, 10));
  }
  return res;
}

function Mois({
  projetId,
  annee,
  mois,
  existantes,
  selection,
  debut,
  fin,
  aujourdhui,
  onClic,
  onOuvrir,
}: {
  projetId: string;
  annee: number;
  mois: number;
  existantes: Map<string, number>;
  selection: Set<string>;
  debut: string | null;
  fin: string | null;
  aujourdhui: string;
  onClic: (date: string, shift: boolean) => void;
  onOuvrir?: () => void;
}) {
  const decalage = premierJour(annee, mois);
  const nb = joursDuMois(annee, mois);
  const cases: (string | null)[] = [...Array(decalage).fill(null), ...Array.from({ length: nb }, (_, i) => iso(annee, mois, i + 1))];
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-center text-sm font-semibold capitalize">
        {MOIS[mois]} {annee}
      </p>
      <div className="grid grid-cols-7 gap-1 text-center">
        {JOURS.map((j, i) => (
          <span key={i} className="text-[11px] font-medium uppercase text-text-muted">
            {j}
          </span>
        ))}
        {cases.map((d, i) => {
          if (!d) return <span key={`vide-${i}`} />;
          const numero = existantes.get(d);
          const choisi = selection.has(d);
          const dansProjet = !!debut && d >= debut && (!fin || d <= fin);
          const classes = cn(
            "flex h-9 items-center justify-center rounded-lg border text-sm transition-colors",
            numero !== undefined
              ? "border-turquoise/60 bg-turquoise/15 font-semibold text-turquoise hover:bg-turquoise/25"
              : choisi
                ? "border-coral bg-coral font-semibold text-ink"
                : dansProjet
                  ? "border-border bg-coral/10 hover:border-coral"
                  : "border-border bg-ink hover:border-coral",
            d === aujourdhui && "ring-2 ring-text/40"
          );
          return numero !== undefined ? (
            <Link key={d} href={`/bookings/documents?projet_id=${projetId}&date=${d}`} title={`Journée J${numero} : ouvrir`} aria-label={`${d} : ouvrir la journée J${numero}`} className={classes} onClick={onOuvrir}>
              {jourDe(d)}
            </Link>
          ) : (
            <button
              key={d}
              type="button"
              onClick={(e) => onClic(d, e.shiftKey)}
              aria-pressed={choisi}
              data-forme="libre"
              data-choisi={choisi}
              aria-label={d}
              className={cn("jour-calendrier", classes)}
            >
              {jourDe(d)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// Création rapide de journées : on clique les jours du tournage (Maj + clic pour tout une période), puis un seul
// bouton les crée. Les jours déjà créés sont en vert et ne sont pas touchés.
export function CalendrierJournees({
  projetId,
  existantes,
  debutProjet,
  finProjet,
  aujourdhui,
  enFenetre = false,
  onOuvrirJournee,
}: {
  projetId: string;
  // date -> numéro de journée (J1, J2…)
  existantes: Record<string, number>;
  debutProjet: string | null;
  finProjet: string | null;
  aujourdhui: string;
  // Affiché dans une fenêtre (bouton « ＋ Journées » d'une journée) : toujours déplié, la fenêtre a son propre « Fermer ».
  enFenetre?: boolean;
  // Clic sur un jour déjà créé : la fenêtre se ferme, la journée s'ouvre.
  onOuvrirJournee?: () => void;
}) {
  const router = useRouter();
  const [ouvert, setOuvert] = useState(enFenetre || (existantes && Object.keys(existantes).length === 0));
  const depart = debutProjet ?? aujourdhui;
  const [annee, setAnnee] = useState(Number(depart.slice(0, 4)));
  const [mois, setMois] = useState(Number(depart.slice(5, 7)) - 1);
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [dernier, setDernier] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ton: "ok" | "erreur"; texte: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const map = new Map(Object.entries(existantes));

  function naviguer(delta: number) {
    const d = new Date(Date.UTC(annee, mois + delta, 1));
    setAnnee(d.getUTCFullYear());
    setMois(d.getUTCMonth());
  }

  function clic(date: string, shift: boolean) {
    setMessage(null);
    setSelection((prev) => {
      const next = new Set(prev);
      if (shift && dernier) {
        for (const d of plage(dernier, date)) if (!map.has(d)) next.add(d);
      } else if (next.has(date)) next.delete(date);
      else next.add(date);
      return next;
    });
    setDernier(date);
  }

  function creer() {
    setMessage(null);
    startTransition(async () => {
      const res = await creerJournees(projetId, Array.from(selection).sort());
      if (res.error) {
        setMessage({ ton: "erreur", texte: res.error });
        return;
      }
      setMessage({ ton: "ok", texte: `${res.crees} journée${(res.crees ?? 0) > 1 ? "s" : ""} créée${(res.crees ?? 0) > 1 ? "s" : ""}.` });
      setSelection(new Set());
      setDernier(null);
      router.refresh();
    });
  }

  const suivant = new Date(Date.UTC(annee, mois + 1, 1));

  if (!ouvert) {
    return (
      <Button type="button" variant="secondary" onClick={() => setOuvert(true)} className="self-start">
        <CalendarDays size={16} />
        Créer des journées au calendrier
      </Button>
    );
  }

  return (
    <div className={cn("flex flex-col gap-3", !enFenetre && "rounded-2xl border border-border-strong bg-ink p-4")}>
      {/* Le dépouillement en PDF fait le même travail d'un coup : journées, besoins, dates des rôles. */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border-strong pb-3">
        <p className="text-sm">Tu as le dépouillement en PDF ? Il crée les journées de figuration avec leurs besoins.</p>
        <ImportDepouillement projetId={projetId} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <CalendarDays size={16} />
          Clique les jours de tournage <span className="font-normal text-text-muted">(Maj + clic : toute une période)</span>
        </p>
        <div className="flex items-center gap-1.5">
          <Button type="button" variant="ghost" onClick={() => naviguer(-1)} aria-label="Mois précédent">
            <ChevronLeft size={16} />
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setAnnee(Number(aujourdhui.slice(0, 4)));
              setMois(Number(aujourdhui.slice(5, 7)) - 1);
            }}
          >
            Aujourd&apos;hui
          </Button>
          <Button type="button" variant="ghost" onClick={() => naviguer(1)} aria-label="Mois suivant">
            <ChevronRight size={16} />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Mois projetId={projetId} annee={annee} mois={mois} existantes={map} selection={selection} debut={debutProjet} fin={finProjet} aujourdhui={aujourdhui} onClic={clic} onOuvrir={onOuvrirJournee} />
        <Mois projetId={projetId} annee={suivant.getUTCFullYear()} mois={suivant.getUTCMonth()} existantes={map} selection={selection} debut={debutProjet} fin={finProjet} aujourdhui={aujourdhui} onClic={clic} onOuvrir={onOuvrirJournee} />
      </div>

      <div className="flex flex-wrap items-center gap-3 text-xs text-text-muted">
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded border border-turquoise/60 bg-turquoise/15" /> déjà créée</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded border border-coral bg-coral" /> à créer</span>
        {debutProjet && <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded border border-border bg-coral/10" /> période du projet</span>}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" disabled={pending || selection.size === 0} onClick={creer}>
          {pending ? "Création…" : selection.size === 0 ? "Choisis des jours" : `Créer ${selection.size} journée${selection.size > 1 ? "s" : ""}`}
        </Button>
        {selection.size > 0 && (
          <Button type="button" variant="ghost" disabled={pending} onClick={() => setSelection(new Set())}>
            Tout effacer
          </Button>
        )}
        {!enFenetre && (
          <Button type="button" variant="ghost" disabled={pending} onClick={() => setOuvert(false)} className="ml-auto">
            Fermer
          </Button>
        )}
      </div>
      {message && <p className={message.ton === "ok" ? "text-sm text-turquoise" : "text-sm text-danger"}>{message.texte}</p>}
    </div>
  );
}
