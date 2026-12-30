"use client";

import Image from "@/components/ui/image";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { formatNom, formatPrenom } from "@/lib/noms";
import { pointerArrivee } from "@/lib/bookings/pointage-actions";
import { correspondPointage, heurePointage, rangerPointage } from "@/lib/bookings/pointage-regles";
import { releverPointage } from "@/lib/releve-client";
import type { Row } from "@/components/bookings/bookings-table";

const RELEVE_MS = 20_000;

type Ligne = {
  id: string;
  statut: string;
  prenom: string;
  nom: string;
  arriveLe: string | null;
  aRepondu: boolean;
  detail: string;
  telephone: string | null;
  portraitUrl: string | null;
};

// Pointage le jour J (29/12/2026) : la liste des personnes qui ont répondu à la convocation, pensée pour le téléphone — une grosse case par personne,
// le compteur en haut, les personnes pas encore arrivées d'abord (avec leur numéro). Plusieurs personnes peuvent
// pointer en même temps : la liste se relit toute seule toutes les 20 secondes.
export function PointageJournee({ rows, projetId, date }: { rows: Row[]; projetId: string; date: string }) {
  const [arrivees, setArrivees] = useState<Record<string, string>>(() =>
    Object.fromEntries(rows.filter((r) => r.arrive_le).map((r) => [r.id, r.arrive_le as string]))
  );
  const [enCours, setEnCours] = useState<Set<string>>(new Set());
  // Même liste, lisible par le relevé automatique sans le relancer.
  const enregistrements = useRef<Set<string>>(new Set());
  const [erreur, setErreur] = useState<string | null>(null);
  const [recherche, setRecherche] = useState("");

  useEffect(() => {
    let actif = true;
    const relever = async () => {
      const lu = await releverPointage(projetId, date);
      if (!actif || !lu || lu.error) return;
      // Les cases en cours d'enregistrement gardent ce qu'on vient de cocher.
      setArrivees((avant) => {
        const suite = { ...lu.arrivees };
        for (const id of enregistrements.current) {
          if (avant[id]) suite[id] = avant[id];
          else delete suite[id];
        }
        return suite;
      });
    };
    const minuterie = window.setInterval(() => {
      if (!document.hidden) void relever();
    }, RELEVE_MS);
    return () => {
      actif = false;
      window.clearInterval(minuterie);
    };
  }, [projetId, date]);

  const { attendus, sansReponse } = useMemo(() => {
    const lignes: Ligne[] = rows.map((r) => ({
      id: r.id,
      statut: r.statut,
      prenom: formatPrenom(r.figurants?.prenom),
      nom: formatNom(r.figurants?.nom),
      arriveLe: arrivees[r.id] ?? null,
      aRepondu: Boolean(r.reponse_recue),
      detail: [r.fonction, r.heure_convocation ? `convoqué·e à ${r.heure_convocation.slice(0, 5).replace(":", "h")}` : null].filter(Boolean).join(" · "),
      telephone: r.figurants?.telephone ?? null,
      portraitUrl: r.portraitUrl,
    }));
    return rangerPointage(lignes);
  }, [rows, arrivees]);

  async function pointer(id: string, arrive: boolean) {
    setErreur(null);
    const avant = arrivees[id];
    enregistrements.current.add(id);
    setEnCours((c) => new Set(c).add(id));
    setArrivees((a) => {
      const suite = { ...a };
      if (arrive) suite[id] = new Date().toISOString();
      else delete suite[id];
      return suite;
    });
    const res = await pointerArrivee(id, arrive);
    enregistrements.current.delete(id);
    setEnCours((c) => {
      const suite = new Set(c);
      suite.delete(id);
      return suite;
    });
    setArrivees((a) => {
      const suite = { ...a };
      const heure = res.error ? avant : res.arriveLe;
      if (heure) suite[id] = heure;
      else delete suite[id];
      return suite;
    });
    if (res.error) setErreur(res.error);
  }

  const arrives = attendus.filter((l) => l.arriveLe).length;
  const manquants = attendus.length - arrives;
  const filtre = (l: Ligne) => !recherche.trim() || correspondPointage(l, recherche);

  const ligne = (l: Ligne) => (
    <li key={l.id} className="flex items-center gap-3 border-b border-border px-1 py-2.5 last:border-b-0">
      <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-full border border-border-strong bg-ink-raised">
        {l.portraitUrl && <Image src={l.portraitUrl} alt="" fill sizes="48px" className="object-cover" />}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <strong className="break-words text-base font-semibold text-text">
          {l.prenom} {l.nom}
        </strong>
        {l.detail && <span className="text-sm text-text-muted">{l.detail}</span>}
        {l.arriveLe ? (
          <span className="text-sm font-semibold text-text">✓ Arrivé·e à {heurePointage(l.arriveLe)}</span>
        ) : (
          l.telephone && (
            <a href={`tel:${l.telephone.replace(/\s+/g, "")}`} className="w-fit text-sm font-semibold text-text underline">
              📞 {l.telephone}
            </a>
          )
        )}
      </span>
      {l.arriveLe ? (
        <Button type="button" variant="ghost" disabled={enCours.has(l.id)} onClick={() => void pointer(l.id, false)} className="shrink-0">
          ↩︎ Pas arrivé·e
        </Button>
      ) : (
        <Button type="button" disabled={enCours.has(l.id)} onClick={() => void pointer(l.id, true)} className="min-h-11 shrink-0 px-5 text-base">
          ✓ Arrivé·e
        </Button>
      )}
    </li>
  );

  const pasArrives = attendus.filter((l) => !l.arriveLe).filter(filtre);
  const dejaArrives = attendus.filter((l) => l.arriveLe).filter(filtre);
  const sansReponseFiltres = sansReponse.filter(filtre);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3 rounded-2xl border-2 border-border-strong bg-ink-raised p-4">
        <div className="flex flex-col">
          <p className="text-3xl font-bold text-text">
            {arrives} arrivé·e{arrives > 1 ? "s" : ""} <span className="text-xl font-semibold">sur {attendus.length} attendu·e{attendus.length > 1 ? "s" : ""}</span>
          </p>
          <p className="text-sm font-semibold text-text">
            {attendus.length === 0
              ? "Personne n'a encore répondu à la convocation de cette journée."
              : manquants === 0
                ? "✓ Tout le monde est là."
                : `Il manque ${manquants} personne${manquants > 1 ? "s" : ""}.`}
          </p>
          <p className="text-sm text-text">Attendu·es : les personnes qui ont répondu à la convocation.</p>
        </div>
        <label className="flex w-full flex-col gap-1 text-sm font-semibold text-text sm:w-64">
          Chercher un nom
          <Input type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Prénom ou nom" />
        </label>
      </div>

      {erreur && (
        <p role="alert" className="rounded-xl border-2 border-border-strong bg-ink px-3 py-2 text-sm font-semibold text-text">
          ⚠️ {erreur}
        </p>
      )}

      {pasArrives.length > 0 && (
        <section className="flex flex-col gap-1">
          <h3 className="text-base font-bold text-text">Pas encore arrivé·es ({pasArrives.length})</h3>
          <ul className="flex flex-col">{pasArrives.map(ligne)}</ul>
        </section>
      )}

      {dejaArrives.length > 0 && (
        <section className="flex flex-col gap-1">
          <h3 className="text-base font-bold text-text">Arrivé·es ({dejaArrives.length})</h3>
          <ul className="flex flex-col">{dejaArrives.map(ligne)}</ul>
        </section>
      )}

      {recherche.trim() && pasArrives.length + dejaArrives.length + sansReponseFiltres.length === 0 && (
        <p className="py-4 text-center text-sm text-text-muted">Personne ne correspond à « {recherche.trim()} » dans cette journée.</p>
      )}

      {sansReponseFiltres.length > 0 && (
        // Ouvert d'office quand personne n'a répondu (journée sans convocation envoyée par le site) ou pendant une recherche.
        <details className="rounded-2xl border-2 border-border-strong bg-ink p-3" open={attendus.length === 0 || Boolean(recherche.trim())}>
          <summary className="cursor-pointer text-base font-bold text-text">
            Confirmé·es sans réponse à la convocation ({sansReponseFiltres.length})
          </summary>
          <p className="mt-1 text-sm text-text-muted">
            Si l&apos;une de ces personnes se présente, tu peux la pointer ici : elle rejoint alors la liste du haut. Son statut ne change pas.
          </p>
          <ul className="mt-1 flex flex-col">{sansReponseFiltres.map(ligne)}</ul>
        </details>
      )}
    </div>
  );
}
