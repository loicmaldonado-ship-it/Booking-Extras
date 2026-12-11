"use client";

import { useMemo, useState, useTransition } from "react";
import { Badge } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";
import { ZoomableImage } from "@/components/ui/zoomable-image";
import { cn } from "@/lib/cn";
import { formatDateShort } from "@/lib/format-date";
import {
  ETAT_LIBELLE,
  ETAT_TON,
  STATUT_PHOTO_LIBELLE,
  etatDemande,
  type DemandeTenue,
  type EtatDemande,
  type PhotoTenue,
  type StatutPhotoTenue,
} from "@/lib/tenues/types";

// Suivi des propositions de tenues : une fiche par personne (photos, avis, fil d'échanges). Commun à l'onglet
// 🧥 Tenues de la journée (équipe casting) et au lien de l'équipe costume : seules les actions changent.

export type ActionsSuivi = {
  avis: (photoId: string, statut: StatutPhotoTenue, avis: string) => Promise<{ error?: string }>;
  ecrire: (demandeId: string, corps: string) => Promise<{ error?: string }>;
  // Équipe casting seulement.
  clore?: (demandeId: string, close: boolean) => Promise<{ error?: string }>;
  // Recharger les données après une action réussie.
  apres: () => void;
};

const FILTRES: { value: EtatDemande | "tout"; label: string }[] = [
  { value: "tout", label: "Tout le monde" },
  { value: "a_regarder", label: "À regarder" },
  { value: "a_revoir", label: "À revoir" },
  { value: "incomplet", label: "Incomplet" },
  { value: "attente", label: "En attente" },
  { value: "validee", label: "Validé" },
];

const TON_PHOTO: Record<StatutPhotoTenue, "default" | "turquoise" | "danger"> = {
  a_voir: "default",
  validee: "turquoise",
  a_revoir: "danger",
};

const AUTEUR: Record<"figurant" | "costume" | "equipe", string> = {
  figurant: "",
  costume: "Équipe costume",
  equipe: "Équipe casting",
};

export function SuiviTenues({
  demandes,
  actions,
  afficherDate = false,
  ecrireAuxSortis = true,
  vide = "Personne n'a encore reçu de demande.",
}: {
  demandes: DemandeTenue[];
  actions: ActionsSuivi;
  // Lien costume : toutes les journées du projet → la date est rappelée sur chaque fiche.
  afficherDate?: boolean;
  // Lien costume : on n'écrit plus à quelqu'un qui ne vient plus (annulé·e, désisté·e, retiré·e).
  ecrireAuxSortis?: boolean;
  vide?: string;
}) {
  const [filtre, setFiltre] = useState<EtatDemande | "tout" | "sortis">("tout");
  const nbSortis = demandes.filter((d) => d.sortie).length;
  const etats = useMemo(() => new Map(demandes.map((d) => [d.id, etatDemande(d)])), [demandes]);
  const compte = (e: EtatDemande | "tout") => (e === "tout" ? demandes.length : demandes.filter((d) => etats.get(d.id) === e).length);
  const visibles = filtre === "tout" ? demandes : filtre === "sortis" ? demandes.filter((d) => d.sortie) : demandes.filter((d) => etats.get(d.id) === filtre);

  if (demandes.length === 0) return <p className="text-sm text-text-muted">{vide}</p>;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrer les fiches">
        {FILTRES.map((f) => (
          <button
            key={f.value}
            type="button"
            aria-pressed={filtre === f.value}
            onClick={() => setFiltre(f.value)}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
              filtre === f.value ? "border-coral bg-coral text-ink" : "border-border-strong text-text hover:border-text"
            )}
          >
            {f.label} ({compte(f.value)})
          </button>
        ))}
        {nbSortis > 0 && (
          <button
            type="button"
            aria-pressed={filtre === "sortis"}
            onClick={() => setFiltre("sortis")}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
              filtre === "sortis" ? "border-coral bg-coral text-ink" : "border-border-strong text-text hover:border-text"
            )}
          >
            ⛔ Ne viennent plus ({nbSortis})
          </button>
        )}
      </div>
      {visibles.length === 0 && <p className="text-sm text-text-muted">Personne dans ce filtre.</p>}
      {visibles.map((d) => (
        <FicheTenue key={d.id} demande={d} etat={etats.get(d.id)!} actions={actions} afficherDate={afficherDate} peutEcrire={ecrireAuxSortis || !d.sortie} />
      ))}
    </div>
  );
}

function FicheTenue({
  demande: d,
  etat,
  actions,
  afficherDate,
  peutEcrire,
}: {
  demande: DemandeTenue;
  etat: EtatDemande;
  actions: ActionsSuivi;
  afficherDate: boolean;
  peutEcrire: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const nom = `${d.prenom} ${d.nom.toUpperCase()}`.trim();
  const galerie = d.photos.filter((p) => p.url).map((p) => ({ src: p.url!, alt: `Tenue de ${nom}` }));

  function lancer(action: () => Promise<{ error?: string }>, apres?: () => void) {
    setErreur(null);
    startTransition(async () => {
      const res = await action();
      if (res.error) setErreur(res.error);
      else {
        apres?.();
        actions.apres();
      }
    });
  }

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-border bg-ink-raised px-4 py-3" aria-label={`Tenues de ${nom}`}>
      {d.sortie && (
        <p className="rounded-lg border-2 border-border-strong bg-ink px-3 py-2 text-sm font-bold text-text">
          ⛔ Ne vient plus ce jour-là ({d.sortie}) — ne plus contacter.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <h3 className={cn("text-sm font-semibold", d.sortie && "line-through decoration-2")}>{nom}</h3>
        {d.telephone && (
          <a href={`tel:${d.telephone.replace(/\s/g, "")}`} className="rounded-full border border-border-strong bg-ink px-2.5 py-0.5 text-xs font-semibold text-text hover:border-text">
            📞 {d.telephone}
          </a>
        )}
        {d.email && (
          <a href={`mailto:${d.email}`} className="rounded-full border border-border-strong bg-ink px-2.5 py-0.5 text-xs font-semibold text-text hover:border-text">
            ✉️ {d.email}
          </a>
        )}
        {afficherDate && <span className="text-xs text-text-muted">{formatDateShort(d.date)}</span>}
        <Badge tone={ETAT_TON[etat]}>{ETAT_LIBELLE[etat]}</Badge>
        <span className="text-xs text-text-muted">
          {d.photos.length} photo{d.photos.length > 1 ? "s" : ""} / {d.minimum} demandée{d.minimum > 1 ? "s" : ""}
        </span>
        {d.close && <Badge>Close</Badge>}
        {actions.clore && (
          <Button
            type="button"
            variant="ghost"
            className="ml-auto px-3 py-1 text-xs"
            disabled={pending}
            onClick={() => lancer(() => actions.clore!(d.id, !d.close))}
          >
            {d.close ? "Rouvrir les dépôts" : "Clore les dépôts"}
          </Button>
        )}
      </div>

      {d.photos.length > 0 ? (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {d.photos.map((p, i) => (
            <PhotoAvecAvis
              key={p.id}
              photo={p}
              nom={nom}
              index={galerie.findIndex((g) => g.src === p.url)}
              galerie={galerie}
              pending={pending}
              surAvis={(statut, avis, apres) => lancer(() => actions.avis(p.id, statut, avis), apres)}
              numero={i + 1}
            />
          ))}
        </div>
      ) : (
        <p className="text-xs text-text-muted">Aucune photo pour l&apos;instant.</p>
      )}

      <div className={cn("flex flex-col gap-2", (peutEcrire || d.messages.length > 0) && "border-t border-border pt-3")}>
        {d.messages.length > 0 && (
          <ul className="flex flex-col gap-1.5">
            {d.messages.map((m) => (
              <li
                key={m.id}
                className={cn(
                  "max-w-[85%] whitespace-pre-wrap rounded-xl px-3 py-2 text-sm",
                  m.auteur === "figurant" ? "self-start bg-ink-raised-2" : "self-end bg-coral/10"
                )}
              >
                <span className="block text-[11px] font-semibold text-text-muted">
                  {m.auteur === "figurant" ? nom : `${m.nom ?? AUTEUR[m.auteur]}${m.nom ? ` · ${AUTEUR[m.auteur]}` : ""}`} ·{" "}
                  {new Date(m.created_at).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                </span>
                {m.corps}
              </li>
            ))}
          </ul>
        )}
        {peutEcrire && (
        <>
        <label className="text-xs font-medium text-text-muted" htmlFor={`msg-${d.id}`}>
          Écrire à {d.prenom}
        </label>
        <Textarea id={`msg-${d.id}`} rows={2} value={message} onChange={(e) => setMessage(e.target.value)} maxLength={2000} />
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="secondary"
            className="px-4 py-1.5 text-xs"
            disabled={pending || !message.trim()}
            onClick={() => lancer(() => actions.ecrire(d.id, message), () => setMessage(""))}
          >
            Envoyer le message
          </Button>
          <span className="text-[11px] text-text-muted">{d.prenom} le voit sur sa page de dépôt (et reçoit une notification).</span>
        </div>
        </>
        )}
        {erreur && <p className="text-sm text-danger">{erreur}</p>}
      </div>
    </section>
  );
}

function PhotoAvecAvis({
  photo: p,
  nom,
  index,
  galerie,
  pending,
  surAvis,
  numero,
}: {
  photo: PhotoTenue;
  nom: string;
  index: number;
  galerie: { src: string; alt: string }[];
  pending: boolean;
  surAvis: (statut: StatutPhotoTenue, avis: string, apres?: () => void) => void;
  numero: number;
}) {
  const [revoir, setRevoir] = useState(false);
  const [avis, setAvis] = useState(p.avis ?? "");

  return (
    <div className="flex flex-col gap-1.5">
      <div className="relative aspect-[3/4] overflow-hidden rounded-lg border border-border bg-ink-raised-2">
        {p.url ? (
          <ZoomableImage src={p.url} alt={`Tenue ${numero} de ${nom}`} gallery={galerie} index={Math.max(0, index)} sizes="220px" />
        ) : (
          <span className="flex h-full items-center justify-center text-xs text-text-muted">Photo indisponible</span>
        )}
      </div>
      <Badge tone={TON_PHOTO[p.statut]} className="self-start">
        {STATUT_PHOTO_LIBELLE[p.statut]}
      </Badge>
      {p.legende && <p className="text-xs">{p.legende}</p>}
      {p.avis && !revoir && (
        <p className="text-xs text-text-muted">
          {p.avis_par ? `${p.avis_par} : ` : ""}
          {p.avis}
        </p>
      )}
      {revoir ? (
        <div className="flex flex-col gap-1.5">
          <Textarea
            rows={2}
            value={avis}
            maxLength={1000}
            onChange={(e) => setAvis(e.target.value)}
            placeholder="Ce qui ne va pas (la personne le verra)"
            aria-label={`Avertissement pour la tenue ${numero} de ${nom}`}
          />
          <div className="flex gap-1.5">
            <Button
              type="button"
              variant="danger"
              className="px-3 py-1 text-xs"
              disabled={pending || !avis.trim()}
              onClick={() => surAvis("a_revoir", avis, () => setRevoir(false))}
            >
              Enregistrer
            </Button>
            <Button type="button" variant="ghost" className="px-3 py-1 text-xs" onClick={() => setRevoir(false)}>
              Annuler
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {p.statut !== "validee" && (
            <Button
              type="button"
              variant="turquoise"
              className="px-3 py-1 text-xs"
              disabled={pending}
              onClick={() => surAvis("validee", "")}
              aria-label={`Valider la tenue ${numero} de ${nom}`}
            >
              Valider
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            className="px-3 py-1 text-xs"
            disabled={pending}
            onClick={() => setRevoir(true)}
            aria-label={`Mettre la tenue ${numero} de ${nom} à revoir`}
          >
            À revoir
          </Button>
          {p.statut !== "a_voir" && (
            <Button
              type="button"
              variant="ghost"
              className="px-3 py-1 text-xs"
              disabled={pending}
              onClick={() => surAvis("a_voir", "")}
              aria-label={`Annuler l'avis sur la tenue ${numero} de ${nom}`}
            >
              Annuler l&apos;avis
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
