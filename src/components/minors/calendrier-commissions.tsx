"use client";
import { useState, useTransition } from "react";
import { Button, AnchorButton } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Modale } from "@/components/ui/modale";
import { PAGE_DRIEETS, ZONES_COMMISSION, anneesDe, type Commission, type ZoneCommission } from "@/lib/minors/commissions";
import { chercherCalendrierCommissions, saveCommissionDates } from "@/lib/minors/commissions-actions";

type Ligne = { cle: number; reunion: string; butoir: string };
let compteur = 0;
const lignesDe = (liste: Commission[], zone: ZoneCommission, annee: number): Ligne[] =>
  liste.filter((c) => c.zone === zone && Number(c.reunion.slice(0, 4)) === annee).sort((a, b) => a.reunion.localeCompare(b.reunion)).map((c) => ({ cle: ++compteur, reunion: c.reunion, butoir: c.butoir }));

// Mise à jour du calendrier des commissions (comptes propriétaires) : le site va voir si la DRIEETS a publié un
// nouveau calendrier, l'ouvre à côté, et les dates se corrigent ici. Le calendrier officiel est une image dans un
// PDF : rien n'est recopié automatiquement, c'est la personne qui valide chaque date.
export function CalendrierCommissions({ commissions, calendrierUrl }: { commissions: Commission[]; calendrierUrl: string | null }) {
  const annees = anneesDe(commissions);
  const [ouvert, setOuvert] = useState(false);
  const [annee, setAnnee] = useState(annees[annees.length - 1] ?? new Date().getFullYear());
  const [lignes, setLignes] = useState<Record<ZoneCommission, Ligne[]>>({ idf: [], "92": [] });
  const [trouve, setTrouve] = useState<{ url: string; nouveau: boolean } | null>(null);
  const [message, setMessage] = useState<{ texte: string; erreur: boolean } | null>(null);
  const [recherche, chercher] = useTransition();
  const [envoi, envoyer] = useTransition();

  const charger = (a: number) => { setAnnee(a); setLignes({ idf: lignesDe(commissions, "idf", a), "92": lignesDe(commissions, "92", a) }); setMessage(null); };
  const ouvrir = () => { charger(annee); setTrouve(null); setOuvert(true); lancerRecherche(); };
  const lancerRecherche = () => { setMessage(null); chercher(async () => {
    const res = await chercherCalendrierCommissions();
    if (res.error || !res.url) { setTrouve(null); setMessage({ texte: res.error ?? "Recherche impossible.", erreur: true }); return; }
    setTrouve({ url: res.url, nouveau: !!res.nouveau });
  }); };
  const modifier = (zone: ZoneCommission, cle: number, champ: "reunion" | "butoir", valeur: string) =>
    setLignes((prev) => ({ ...prev, [zone]: prev[zone].map((l) => (l.cle === cle ? { ...l, [champ]: valeur } : l)) }));
  const ajouter = (zone: ZoneCommission) => setLignes((prev) => ({ ...prev, [zone]: [...prev[zone], { cle: ++compteur, reunion: "", butoir: "" }] }));
  const enregistrer = () => envoyer(async () => {
    // Une ligne entièrement vide est retirée.
    const liste: Commission[] = ZONES_COMMISSION.flatMap(({ zone }) => lignes[zone].filter((l) => l.reunion || l.butoir).map((l) => ({ zone, reunion: l.reunion, butoir: l.butoir })));
    const res = await saveCommissionDates(annee, liste, trouve?.url ?? null);
    setMessage({ texte: res.error ?? res.success ?? "Enregistré.", erreur: !!res.error });
    if (!res.error && trouve) setTrouve({ ...trouve, nouveau: false });
  });

  return <>
    <Button type="button" variant="secondary" taille="petit" onClick={ouvrir}>🔄 Mettre à jour les dates de commission</Button>
    {ouvert && <Modale titre="Dates de commission DRIEETS" sousTitre="Le calendrier officiel est une image : ouvre-le à côté et vérifie chaque date." onClose={() => setOuvert(false)} large>
      <div className="flex flex-col gap-5">
        <section className="flex flex-col gap-2 rounded-xl border-2 border-border p-4">
          <p className="text-sm font-semibold">{recherche ? "Recherche sur le site de la DRIEETS…" : !trouve ? "Calendrier de la DRIEETS non trouvé." : trouve.nouveau ? "🆕 La DRIEETS a publié un calendrier que le site ne connaît pas encore." : "✓ Pas de nouveau calendrier : celui de la DRIEETS est déjà pris en compte."}</p>
          <div className="flex flex-wrap gap-2">
            {(trouve?.url ?? calendrierUrl) && <AnchorButton variant="secondary" taille="petit" href={(trouve?.url ?? calendrierUrl)!} target="_blank" rel="noreferrer">📄 Ouvrir le calendrier officiel</AnchorButton>}
            <AnchorButton variant="secondary" taille="petit" href={PAGE_DRIEETS} target="_blank" rel="noreferrer">Page de la DRIEETS ↗</AnchorButton>
            <Button type="button" variant="secondary" taille="petit" disabled={recherche} onClick={lancerRecherche}>🔄 Chercher à nouveau</Button>
          </div>
        </section>
        <label className="flex flex-wrap items-center gap-3 text-sm font-semibold">Année du calendrier
          <Input type="number" className="w-28" min={2026} max={2100} value={annee} onChange={(e) => { const a = Number(e.target.value); if (a >= 2026 && a <= 2100) charger(a); else setAnnee(a); }} />
          <span className="font-normal text-text-muted">{annees.includes(annee) ? "Année déjà enregistrée : tu la corriges." : "Nouvelle année : ajoute ses dates."}</span>
        </label>
        <div className="grid gap-5 md:grid-cols-2">{ZONES_COMMISSION.map(({ zone, court }) => <section key={zone} className="flex flex-col gap-2">
          <h3 className="text-base font-semibold">Colonne {court}</h3>
          {lignes[zone].length === 0 && <p className="text-sm text-text-muted">Aucune date pour {annee}.</p>}
          <ul className="flex flex-col gap-2">{lignes[zone].map((l, i) => <li key={l.cle} className="grid grid-cols-2 gap-2 rounded-xl border-2 border-border p-2">
            <label className="flex flex-col gap-1 text-xs font-semibold">Réunion n° {i + 1}<Input type="date" value={l.reunion} onChange={(e) => modifier(zone, l.cle, "reunion", e.target.value)} /></label>
            <label className="flex flex-col gap-1 text-xs font-semibold">Dépôt au plus tard le<Input type="date" value={l.butoir} onChange={(e) => modifier(zone, l.cle, "butoir", e.target.value)} /></label>
          </li>)}</ul>
          <Button type="button" variant="secondary" taille="petit" className="self-start" onClick={() => ajouter(zone)}>＋ Ajouter une réunion</Button>
        </section>)}</div>
        <p className="text-xs text-text-muted">Pour retirer une réunion, vide ses deux dates. Rien ne change tant que tu n’as pas enregistré.</p>
        {message && <p role={message.erreur ? "alert" : "status"} className={`text-sm font-semibold ${message.erreur ? "text-danger" : ""}`}>{message.erreur ? "⚠️ " : "✓ "}{message.texte}</p>}
        <div className="flex flex-wrap gap-2">
          <Button type="button" disabled={envoi} onClick={enregistrer}>{envoi ? "Enregistrement…" : `Enregistrer le calendrier ${annee}`}</Button>
          <Button type="button" variant="secondary" onClick={() => setOuvert(false)}>Fermer</Button>
        </div>
      </div>
    </Modale>}
  </>;
}
