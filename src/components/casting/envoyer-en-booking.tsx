"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { lancerEnvol } from "@/components/ui/effets";
import { Input, Select } from "@/components/ui/field";
import { envoyerValidesEnBooking } from "@/lib/casting/booking-actions";
import { CACHETS, type Cachet } from "@/lib/candidatures/types";
import type { CategorieCachet } from "@/lib/casting/types";

const CACHET_PAR_CATEGORIE: Record<CategorieCachet, Cachet> = {
  role: "Rôle",
  silhouette: "Silhouette",
  doublure: "Doublure simple",
};

// Envoie en booking les profils « Validé » sélectionnés d'un rôle : un booking par personne et par jour du tournage.
export function EnvoyerEnBooking({
  roleId,
  roleNom,
  categorie,
  dateDebut,
  dateFin,
  idsValides,
  nbSelection,
  envoyerAvec = envoyerValidesEnBooking,
}: {
  roleId: string;
  roleNom: string;
  categorie: CategorieCachet;
  dateDebut: string | null;
  dateFin: string | null;
  // Profils sélectionnés au statut Validé : les seuls qui partent.
  idsValides: string[];
  nbSelection: number;
  // Depuis une journée de casting présentiel : les identifiants sont ceux des cartes de la journée.
  envoyerAvec?: typeof envoyerValidesEnBooking;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const cadre = useRef<HTMLDivElement>(null);
  const [debut, setDebut] = useState(dateDebut ?? "");
  const [fin, setFin] = useState(dateFin && dateFin !== dateDebut ? dateFin : "");
  const [fonction, setFonction] = useState(roleNom);
  const [cachet, setCachet] = useState<Cachet>(CACHET_PAR_CATEGORIE[categorie]);
  const [message, setMessage] = useState<{ ton: "ok" | "erreur"; texte: string } | null>(null);

  const nbEcartes = nbSelection - idsValides.length;

  function envoyer() {
    setMessage(null);
    startTransition(async () => {
      const res = await envoyerAvec({
        roleId,
        entryIds: idsValides,
        dateDebut: debut,
        dateFin: fin || null,
        fonction,
        cachet,
      });
      if (res.error) {
        setMessage({ ton: "erreur", texte: res.error });
        return;
      }
      const ok = res.ok ?? 0;
      const deja = res.deja ?? 0;
      setMessage({
        ton: "ok",
        texte: `${ok} booking${ok > 1 ? "s" : ""} créé${ok > 1 ? "s" : ""}${deja ? `, ${deja} déjà présent${deja > 1 ? "s" : ""}` : ""}. Retrouve-les dans Bookings.`,
      });
      // Les photos des profils envoyés s'envolent vers l'onglet Bookings (cartes repérées par l'identifiant de la fiche casting).
      lancerEnvol("bookings", idsValides, ok, cadre.current);
      router.refresh();
    });
  }

  return (
    <div ref={cadre} className="flex flex-col gap-2 rounded-lg border border-border bg-ink px-3 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-text-muted">→ Booking :</span>
        <label className="flex items-center gap-1 text-xs text-text-muted">
          du
          <Input type="date" value={debut} onChange={(e) => setDebut(e.target.value)} className="w-40 text-xs" />
        </label>
        <label className="flex items-center gap-1 text-xs text-text-muted">
          au
          <Input type="date" value={fin} min={debut || undefined} onChange={(e) => setFin(e.target.value)} className="w-40 text-xs" />
        </label>
        <Input
          value={fonction}
          data-requis
          onChange={(e) => setFonction(e.target.value)}
          placeholder="Fonction"
          maxLength={120}
          className="w-48 text-xs"
          aria-label="Fonction"
        />
        <Select value={cachet} onChange={(e) => setCachet(e.target.value as Cachet)} className="w-44 text-xs" aria-label="Cachet">
          {CACHETS.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>
        <Button type="button" variant="secondary" disabled={pending || idsValides.length === 0 || !debut || !fonction.trim()} onClick={envoyer}>
          {pending ? "Envoi…" : `Envoyer en booking (${idsValides.length})`}
        </Button>
      </div>
      <p className="text-xs text-text-muted">
        Un booking par personne et par jour, du premier au dernier jour (laisse « au » vide pour un seul jour). Un
        couple part à deux : le ou la partenaire est booké·e aussi (mêmes jours, fonction et cachet).
        {nbEcartes > 0 && ` ${nbEcartes} profil${nbEcartes > 1 ? "s" : ""} sélectionné${nbEcartes > 1 ? "s" : ""} pas encore « Validé » ne par${nbEcartes > 1 ? "tent" : "t"} pas.`}
      </p>
      {message && <p className={message.ton === "ok" ? "text-xs text-turquoise" : "text-xs text-danger"}>{message.texte}</p>}
    </div>
  );
}
